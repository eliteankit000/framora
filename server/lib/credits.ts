import { db, now, uid } from '../db.ts';

export const BILLING_COMMERCIAL_CONFIGURED = false;
export const PAYMENT_PROVIDER_STATUS = 'BLOCKED — commercial pricing (COM-01..17) and payment vendor not approved';

export type RenderCostProvider = (params: { aspectRatio: string; resolution: string }) => number;

let activeCostProvider: RenderCostProvider | null = null;

export function setRenderCostProvider(provider: RenderCostProvider | null): void {
  activeCostProvider = provider;
}

export function getRequiredRenderCredits(params: { aspectRatio: string; resolution: string }): number {
  if (activeCostProvider) {
    const cost = activeCostProvider(params);
    if (!Number.isInteger(cost) || cost < 0) throw new Error('Invalid render credit cost');
    return cost;
  }
  if (!BILLING_COMMERCIAL_CONFIGURED) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('Commercial pricing COM-01..17 is not approved; billable rendering is blocked');
    }
    return 0;
  }
  throw new Error('Render cost provider not configured');
}

export class InsufficientCreditsError extends Error {
  readonly status = 402;
  constructor(message = 'Insufficient credits for this operation') {
    super(message);
  }
}

function ensureAccount(userId: string) {
  const ts = now();
  db.prepare(
    `INSERT INTO credit_accounts (id, user_id, available_balance, reserved_balance, created_at, updated_at)
     VALUES (?, ?, 0, 0, ?, ?) ON CONFLICT (user_id) DO NOTHING`,
  ).run(uid('cacc'), userId, ts, ts);
}

export function grantCredits(params: {
  userId: string;
  lotType: 'monthly' | 'topup' | 'grant';
  credits: number;
  idempotencyKey: string;
  expiresAt?: string | null;
}) {
  if (!Number.isInteger(params.credits) || params.credits <= 0) {
    throw new Error('Grant credits must be a positive integer');
  }
  return db.transaction(() => {
    db.prepare("SELECT set_config('app.tenant_id', ?, true), set_config('app.role_context', 'api', true)").get(params.userId);
    const existing = db.prepare('SELECT * FROM credit_lots WHERE idempotency_key = ?').get(params.idempotencyKey) as any;
    if (existing) return { lot: existing, deduplicated: true };

    ensureAccount(params.userId);
    const ts = now();
    const lotId = uid('clot');

    db.prepare(
      `INSERT INTO credit_lots (id, user_id, lot_type, total_credits, available_credits, reserved_credits, expires_at, idempotency_key, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?, ?)`,
    ).run(lotId, params.userId, params.lotType, params.credits, params.credits, params.expiresAt ?? null, params.idempotencyKey, ts, ts);

    db.prepare(
      `UPDATE credit_accounts SET available_balance = available_balance + ?, updated_at = ? WHERE user_id = ?`,
    ).run(params.credits, ts, params.userId);

    db.prepare(
      `INSERT INTO credit_ledger_entries (id, user_id, lot_id, entry_type, delta_available, delta_reserved, reference_type, reference_id, idempotency_key, created_at)
       VALUES (?, ?, ?, 'grant', ?, 0, 'credit_lot', ?, ?, ?)`,
    ).run(uid('cled'), params.userId, lotId, params.credits, lotId, `grant:${params.idempotencyKey}`, ts);

    return { lot: db.prepare('SELECT * FROM credit_lots WHERE id = ?').get(lotId), deduplicated: false };
  })();
}

/**
 * Atomically reserves credits from eligible lots: monthly lots first, then topup/grant lots.
 */
export function reserveCredits(params: {
  userId: string;
  operationType: string;
  operationId: string;
  credits: number;
  idempotencyKey: string;
  ttlSeconds?: number;
}) {
  if (!Number.isInteger(params.credits) || params.credits <= 0) {
    throw new Error('Reservation credits must be a positive integer');
  }
  return db.transaction(() => {
    db.prepare("SELECT set_config('app.tenant_id', ?, true), set_config('app.role_context', 'api', true)").get(params.userId);
    const existing = db.prepare('SELECT * FROM credit_reservations WHERE idempotency_key = ?').get(params.idempotencyKey) as any;
    if (existing) return { reservation: existing, deduplicated: true };

    ensureAccount(params.userId);
    const account = db.prepare('SELECT * FROM credit_accounts WHERE user_id = ? FOR UPDATE').get(params.userId) as any;
    if (!account || Number(account.available_balance) < params.credits) {
      throw new InsufficientCreditsError();
    }

    // Monthly lots must be consumed before topup/grant lots (locked in deterministic order)
    const lots = db.prepare(
      `SELECT * FROM credit_lots
       WHERE user_id = ? AND available_credits > 0 AND (expires_at IS NULL OR expires_at > NOW())
       ORDER BY CASE lot_type WHEN 'monthly' THEN 0 WHEN 'grant' THEN 1 ELSE 2 END, created_at ASC, id ASC
       FOR UPDATE`,
    ).all(params.userId) as any[];

    let remaining = params.credits;
    const allocations: Array<{ lotId: string; lotType: string; amount: number }> = [];
    const ts = now();
    const ttlMs = (params.ttlSeconds ?? 3600) * 1000;
    const expiresAt = new Date(Date.now() + ttlMs).toISOString();

    for (const lot of lots) {
      if (remaining <= 0) break;
      const take = Math.min(remaining, Number(lot.available_credits));
      if (take <= 0) continue;
      const upd = db.prepare(
        `UPDATE credit_lots
         SET available_credits = available_credits - ?, reserved_credits = reserved_credits + ?, updated_at = ?
         WHERE id = ? AND available_credits >= ?`,
      ).run(take, take, ts, lot.id, take);
      if (upd.changes !== 1) throw new InsufficientCreditsError('Concurrent credit reservation conflict');
      allocations.push({ lotId: lot.id, lotType: lot.lot_type, amount: take });
      remaining -= take;
    }

    if (remaining > 0) {
      throw new InsufficientCreditsError();
    }

    const resId = uid('cres');
    db.prepare(
      `INSERT INTO credit_reservations (id, user_id, operation_type, operation_id, reserved_credits, settled_credits, status, lot_allocations, idempotency_key, expires_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 0, 'reserved', ?, ?, ?, ?, ?)`,
    ).run(resId, params.userId, params.operationType, params.operationId, params.credits, JSON.stringify(allocations), params.idempotencyKey, expiresAt, ts, ts);

    const accUpd = db.prepare(
      `UPDATE credit_accounts
       SET available_balance = available_balance - ?, reserved_balance = reserved_balance + ?, updated_at = ?
       WHERE user_id = ? AND available_balance >= ?`,
    ).run(params.credits, params.credits, ts, params.userId, params.credits);
    if (accUpd.changes !== 1) throw new InsufficientCreditsError();

    for (const alloc of allocations) {
      db.prepare(
        `INSERT INTO credit_ledger_entries (id, user_id, lot_id, reservation_id, entry_type, delta_available, delta_reserved, reference_type, reference_id, idempotency_key, created_at)
         VALUES (?, ?, ?, ?, 'reserve', ?, ?, ?, ?, ?, ?)`,
      ).run(uid('cled'), params.userId, alloc.lotId, resId, -alloc.amount, alloc.amount, params.operationType, params.operationId, `reserve:${params.idempotencyKey}:${alloc.lotId}`, ts);
    }

    return { reservation: db.prepare('SELECT * FROM credit_reservations WHERE id = ?').get(resId), deduplicated: false };
  })();
}

export function releaseReservation(params: { reservationId: string; userId: string; idempotencyKey: string }) {
  return db.transaction(() => {
    db.prepare("SELECT set_config('app.tenant_id', ?, true), set_config('app.role_context', 'api', true)").get(params.userId);
    const res = db.prepare('SELECT * FROM credit_reservations WHERE id = ? AND user_id = ? FOR UPDATE').get(params.reservationId, params.userId) as any;
    if (!res) throw new Error('Reservation not found');
    if (res.status === 'released') return { reservation: res, deduplicated: true };
    if (res.status !== 'reserved') throw new Error(`Cannot release reservation in status ${res.status}`);

    db.prepare('SELECT * FROM credit_accounts WHERE user_id = ? FOR UPDATE').get(params.userId);
    const allocations = typeof res.lot_allocations === 'string' ? JSON.parse(res.lot_allocations) : res.lot_allocations;
    const ts = now();

    for (const alloc of allocations as Array<{ lotId: string; amount: number }>) {
      db.prepare('SELECT * FROM credit_lots WHERE id = ? FOR UPDATE').get(alloc.lotId);
      db.prepare(
        `UPDATE credit_lots
         SET available_credits = available_credits + ?, reserved_credits = reserved_credits - ?, updated_at = ?
         WHERE id = ? AND reserved_credits >= ?`,
      ).run(alloc.amount, alloc.amount, ts, alloc.lotId, alloc.amount);

      db.prepare(
        `INSERT INTO credit_ledger_entries (id, user_id, lot_id, reservation_id, entry_type, delta_available, delta_reserved, reference_type, reference_id, idempotency_key, created_at)
         VALUES (?, ?, ?, ?, 'release', ?, ?, ?, ?, ?, ?)`,
      ).run(uid('cled'), params.userId, alloc.lotId, res.id, alloc.amount, -alloc.amount, res.operation_type, res.operation_id, `release:${params.idempotencyKey}:${alloc.lotId}`, ts);
    }

    db.prepare(
      `UPDATE credit_accounts
       SET available_balance = available_balance + ?, reserved_balance = reserved_balance - ?, updated_at = ?
       WHERE user_id = ? AND reserved_balance >= ?`,
    ).run(res.reserved_credits, res.reserved_credits, ts, params.userId, res.reserved_credits);

    db.prepare(`UPDATE credit_reservations SET status = 'released', updated_at = ? WHERE id = ?`).run(ts, res.id);
    return { reservation: db.prepare('SELECT * FROM credit_reservations WHERE id = ?').get(res.id), deduplicated: false };
  })();
}

export function settleReservation(params: { reservationId: string; userId: string; idempotencyKey: string }) {
  return db.transaction(() => {
    db.prepare("SELECT set_config('app.tenant_id', ?, true), set_config('app.role_context', 'api', true)").get(params.userId);
    const res = db.prepare('SELECT * FROM credit_reservations WHERE id = ? AND user_id = ? FOR UPDATE').get(params.reservationId, params.userId) as any;
    if (!res) throw new Error('Reservation not found');
    if (res.status === 'settled') return { reservation: res, deduplicated: true };
    if (res.status !== 'reserved') throw new Error(`Cannot settle reservation in status ${res.status}`);

    db.prepare('SELECT * FROM credit_accounts WHERE user_id = ? FOR UPDATE').get(params.userId);
    const allocations = typeof res.lot_allocations === 'string' ? JSON.parse(res.lot_allocations) : res.lot_allocations;
    const ts = now();

    for (const alloc of allocations as Array<{ lotId: string; amount: number }>) {
      db.prepare('SELECT * FROM credit_lots WHERE id = ? FOR UPDATE').get(alloc.lotId);
      db.prepare(
        `UPDATE credit_lots SET reserved_credits = reserved_credits - ?, updated_at = ? WHERE id = ? AND reserved_credits >= ?`,
      ).run(alloc.amount, ts, alloc.lotId, alloc.amount);

      db.prepare(
        `INSERT INTO credit_ledger_entries (id, user_id, lot_id, reservation_id, entry_type, delta_available, delta_reserved, reference_type, reference_id, idempotency_key, created_at)
         VALUES (?, ?, ?, ?, 'settle', 0, ?, ?, ?, ?, ?)`,
      ).run(uid('cled'), params.userId, alloc.lotId, res.id, -alloc.amount, res.operation_type, res.operation_id, `settle:${params.idempotencyKey}:${alloc.lotId}`, ts);
    }

    db.prepare(
      `UPDATE credit_accounts SET reserved_balance = reserved_balance - ?, updated_at = ? WHERE user_id = ? AND reserved_balance >= ?`,
    ).run(res.reserved_credits, ts, params.userId, res.reserved_credits);

    db.prepare(`UPDATE credit_reservations SET status = 'settled', settled_credits = reserved_credits, updated_at = ? WHERE id = ?`).run(ts, res.id);
    return { reservation: db.prepare('SELECT * FROM credit_reservations WHERE id = ?').get(res.id), deduplicated: false };
  })();
}

export function expireStaleReservations(): number {
  const expired = db.prepare(
    `SELECT id, user_id FROM credit_reservations WHERE status = 'reserved' AND expires_at IS NOT NULL AND expires_at < NOW()`,
  ).all() as Array<{ id: string; user_id: string }>;
  let releasedCount = 0;
  for (const row of expired) {
    try {
      releaseReservation({ reservationId: row.id, userId: row.user_id, idempotencyKey: `expire:${row.id}` });
      releasedCount++;
    } catch {}
  }
  return releasedCount;
}
