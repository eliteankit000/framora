import type { TxClient } from './pg-pool.ts';
import { uid, withOptionalTransaction } from '../db.ts';
import { detectR1SchemaCapabilities } from './r1-db-contract.ts';

export const BILLING_COMMERCIAL_CONFIGURED = false;
export const PAYMENT_PROVIDER_STATUS = 'BLOCKED — commercial pricing (COM-01..17) and payment vendor not approved';

export type RenderCostProvider = (params: { aspectRatio: string; resolution: string; durationSec?: number }) => number;

let customCostProvider: RenderCostProvider | null = null;

export function setRenderCostProvider(provider: RenderCostProvider | null): void {
  customCostProvider = provider;
}

export function getRequiredRenderCredits(params: { aspectRatio: string; resolution: string; durationSec?: number }): number {
  if (customCostProvider) {
    const val = customCostProvider(params);
    if (!Number.isInteger(val) || val < 0) {
      throw new Error('Render cost provider returned invalid credit amount');
    }
    return val;
  }
  if (process.env.NODE_ENV === 'production' && !BILLING_COMMERCIAL_CONFIGURED) {
    throw new Error('Commercial pricing schedule is not approved for production renders');
  }
  const envRate = process.env.FRAMORA_RENDER_BASE_CREDITS;
  if (envRate && /^\d+$/.test(envRate)) {
    return Number(envRate);
  }
  return 0;
}

export class InsufficientCreditsError extends Error {
  status = 402;
  required: number;
  available: number;
  constructor(required: number, available: number) {
    super(`Insufficient credits: required ${required}, available ${available}`);
    this.name = 'InsufficientCreditsError';
    this.required = required;
    this.available = available;
  }
}

export class CreditConflictError extends Error {
  status: number;
  code: string;
  constructor(message: string, status = 409, code = 'CREDIT_CONFLICT') {
    super(message);
    this.name = 'CreditConflictError';
    this.status = status;
    this.code = code;
  }
}

async function ensureCreditAccountTx(tx: TxClient, userId: string): Promise<void> {
  await tx.run(
    `INSERT INTO credit_accounts (id, user_id, available_balance, reserved_balance)
     VALUES (?, ?, 0, 0)
     ON CONFLICT (user_id) DO NOTHING`,
    [uid('ca'), userId],
  );
}

export async function getCreditBalanceTx(tx: TxClient, userId: string): Promise<{ available_balance: number; reserved_balance: number }> {
  await ensureCreditAccountTx(tx, userId);
  const row = await tx.get<{ available_balance: number; reserved_balance: number }>(
    `SELECT available_balance, reserved_balance FROM credit_accounts WHERE user_id = ?`,
    [userId],
  );
  return row ?? { available_balance: 0, reserved_balance: 0 };
}

export async function getCreditBalance(userId: string) {
  return withOptionalTransaction(
    undefined,
    { tenantId: userId, userId, roleContext: 'api', purpose: 'get_credit_balance' },
    (tx) => getCreditBalanceTx(tx, userId),
  );
}

export async function grantCreditsTx(
  tx: TxClient,
  params: {
    userId: string;
    credits: number;
    lotType: 'monthly' | 'topup' | 'grant';
    idempotencyKey: string;
    expiresAt?: string | null;
    referenceType?: string;
    referenceId?: string;
  },
) {
  if (!Number.isInteger(params.credits) || params.credits <= 0) {
    throw new CreditConflictError('Credits grant must be a positive integer', 400);
  }

  await ensureCreditAccountTx(tx, params.userId);
  await tx.get(`SELECT * FROM credit_accounts WHERE user_id = ? FOR UPDATE`, [params.userId]);

  const existing = await tx.get<Record<string, any>>(
    `SELECT * FROM credit_lots WHERE idempotency_key = ?`,
    [params.idempotencyKey],
  );
  if (existing) {
    if (existing.user_id !== params.userId || existing.total_credits !== params.credits || existing.lot_type !== params.lotType) {
      throw new CreditConflictError('Idempotency key already used with different grant payload', 409, 'IDEMPOTENCY_CONFLICT');
    }
    return {
      lot: existing,
      account: await tx.get(`SELECT * FROM credit_accounts WHERE user_id = ?`, [params.userId]),
      deduplicated: true,
    };
  }

  const lotId = uid('lot');
  await tx.run(
    `INSERT INTO credit_lots (id, user_id, lot_type, total_credits, available_credits, reserved_credits, expires_at, idempotency_key)
     VALUES (?, ?, ?, ?, ?, 0, ?, ?)`,
    [lotId, params.userId, params.lotType, params.credits, params.credits, params.expiresAt ?? null, params.idempotencyKey],
  );

  await tx.run(
    `UPDATE credit_accounts
     SET available_balance = available_balance + ?, updated_at = NOW()
     WHERE user_id = ?`,
    [params.credits, params.userId],
  );

  await tx.run(
    `INSERT INTO credit_ledger_entries (id, user_id, lot_id, entry_type, delta_available, delta_reserved, reference_type, reference_id, idempotency_key)
     VALUES (?, ?, ?, 'grant', ?, 0, ?, ?, ?)`,
    [
      uid('led'),
      params.userId,
      lotId,
      params.credits,
      params.referenceType ?? params.lotType,
      params.referenceId ?? lotId,
      `grant:${params.idempotencyKey}`,
    ],
  );

  return {
    lot: await tx.get<Record<string, any>>(`SELECT * FROM credit_lots WHERE id = ?`, [lotId]),
    account: await tx.get<Record<string, any>>(`SELECT * FROM credit_accounts WHERE user_id = ?`, [params.userId]),
    deduplicated: false,
  };
}

export async function grantCredits(params: {
  userId: string;
  credits: number;
  lotType: 'monthly' | 'topup' | 'grant';
  idempotencyKey: string;
  expiresAt?: string | null;
  referenceType?: string;
  referenceId?: string;
}) {
  return withOptionalTransaction(
    undefined,
    { tenantId: params.userId, userId: params.userId, roleContext: 'api', purpose: 'grant_credits' },
    (tx) => grantCreditsTx(tx, params),
  );
}

export async function reserveCreditsTx(
  tx: TxClient,
  params: {
    userId: string;
    operationType: string;
    operationId: string;
    credits: number;
    idempotencyKey: string;
    expiresInSec?: number;
    ttlSeconds?: number;
  },
) {
  if (!Number.isInteger(params.credits) || params.credits <= 0) {
    throw new CreditConflictError('Reserved credits must be a positive integer', 400);
  }

  await ensureCreditAccountTx(tx, params.userId);
  const acc = await tx.get<{ available_balance: number }>(
    `SELECT available_balance FROM credit_accounts WHERE user_id = ? FOR UPDATE`,
    [params.userId],
  );

  const existingRes = await tx.get<Record<string, any>>(
    `SELECT * FROM credit_reservations WHERE idempotency_key = ?`,
    [params.idempotencyKey],
  );
  if (existingRes) {
    if (
      existingRes.user_id !== params.userId ||
      existingRes.operation_type !== params.operationType ||
      Number(existingRes.reserved_credits) !== params.credits
    ) {
      throw new CreditConflictError('Reservation idempotency key mismatch', 409, 'IDEMPOTENCY_CONFLICT');
    }
    return {
      reservation: existingRes,
      account: await tx.get(`SELECT * FROM credit_accounts WHERE user_id = ?`, [params.userId]),
      deduplicated: true,
    };
  }

  const available = acc?.available_balance ?? 0;
  if (available < params.credits) {
    throw new InsufficientCreditsError(params.credits, available);
  }

  const lots = await tx.all<{ id: string; lot_type: string; available_credits: number }>(
    `SELECT id, lot_type, available_credits FROM credit_lots
     WHERE user_id = ? AND available_credits > 0 AND (expires_at IS NULL OR expires_at > NOW())
     ORDER BY CASE WHEN lot_type = 'monthly' THEN 0 WHEN lot_type = 'grant' THEN 1 ELSE 2 END, created_at ASC
     FOR UPDATE`,
    [params.userId],
  );

  let remaining = params.credits;
  const allocations: Array<{ lot_id: string; lotId: string; lotType: string; credits: number; amount: number }> = [];

  for (const lot of lots) {
    if (remaining <= 0) break;
    const take = Math.min(remaining, lot.available_credits);
    if (take > 0) {
      await tx.run(
        `UPDATE credit_lots
         SET available_credits = available_credits - ?, reserved_credits = reserved_credits + ?, updated_at = NOW()
         WHERE id = ?`,
        [take, take, lot.id],
      );
      allocations.push({ lot_id: lot.id, lotId: lot.id, lotType: lot.lot_type, credits: take, amount: take });
      remaining -= take;
    }
  }

  if (remaining > 0) {
    throw new InsufficientCreditsError(params.credits, params.credits - remaining);
  }

  await tx.run(
    `UPDATE credit_accounts
     SET available_balance = available_balance - ?, reserved_balance = reserved_balance + ?, updated_at = NOW()
     WHERE user_id = ?`,
    [params.credits, params.credits, params.userId],
  );

  const resId = uid('cres');
  const ttlSec = params.ttlSeconds ?? params.expiresInSec ?? 3600;
  const expiresAtIso = new Date(Date.now() + ttlSec * 1000).toISOString();
  await tx.run(
    `INSERT INTO credit_reservations (id, user_id, operation_type, operation_id, reserved_credits, status, lot_allocations, idempotency_key, expires_at)
     VALUES (?, ?, ?, ?, ?, 'reserved', ?, ?, ?)`,
    [resId, params.userId, params.operationType, params.operationId, params.credits, JSON.stringify(allocations), params.idempotencyKey, expiresAtIso],
  );

  for (const alloc of allocations) {
    await tx.run(
      `INSERT INTO credit_ledger_entries (id, user_id, lot_id, reservation_id, entry_type, delta_available, delta_reserved, reference_type, reference_id, idempotency_key)
       VALUES (?, ?, ?, ?, 'reserve', ?, ?, ?, ?, ?)`,
      [
        uid('led'),
        params.userId,
        alloc.lot_id,
        resId,
        -alloc.credits,
        alloc.credits,
        params.operationType,
        params.operationId,
        `res:${params.idempotencyKey}:${alloc.lot_id}`,
      ],
    );
  }

  return {
    reservation: await tx.get<Record<string, any>>(`SELECT * FROM credit_reservations WHERE id = ?`, [resId]),
    account: await tx.get<Record<string, any>>(`SELECT * FROM credit_accounts WHERE user_id = ?`, [params.userId]),
    deduplicated: false,
  };
}

export async function reserveCredits(params: {
  userId: string;
  operationType: string;
  operationId: string;
  credits: number;
  idempotencyKey: string;
  expiresInSec?: number;
  ttlSeconds?: number;
}) {
  return withOptionalTransaction(
    undefined,
    { tenantId: params.userId, userId: params.userId, roleContext: 'api', purpose: 'reserve_credits' },
    (tx) => reserveCreditsTx(tx, params),
  );
}

export async function releaseReservationTx(
  tx: TxClient,
  params: { reservationId: string; userId: string; idempotencyKey: string },
) {
  await tx.get(`SELECT * FROM credit_accounts WHERE user_id = ? FOR UPDATE`, [params.userId]);
  const resRow = await tx.get<{
    id: string;
    user_id: string;
    status: string;
    reserved_credits: number;
    settled_credits: number;
    lot_allocations: Array<{ lot_id: string; credits: number }> | string;
    operation_type: string;
    operation_id: string;
  }>(
    `SELECT * FROM credit_reservations WHERE id = ? AND user_id = ? FOR UPDATE`,
    [params.reservationId, params.userId],
  );
  if (!resRow) throw new CreditConflictError('Credit reservation not found', 404);
  if (resRow.status === 'released') return resRow;
  if (resRow.status !== 'reserved') {
    throw new CreditConflictError(`Cannot release reservation in status ${resRow.status}`, 409);
  }

  const allocations: Array<{ lot_id?: string; lotId?: string; credits?: number; amount?: number }> =
    typeof resRow.lot_allocations === 'string'
      ? JSON.parse(resRow.lot_allocations)
      : (resRow.lot_allocations ?? []);

  for (const alloc of allocations) {
    const lid = alloc.lot_id ?? alloc.lotId!;
    const amt = alloc.credits ?? alloc.amount ?? 0;
    await tx.get(`SELECT id FROM credit_lots WHERE id = ? FOR UPDATE`, [lid]);
    await tx.run(
      `UPDATE credit_lots
       SET available_credits = available_credits + ?, reserved_credits = reserved_credits - ?, updated_at = NOW()
       WHERE id = ?`,
      [amt, amt, lid],
    );
    await tx.run(
      `INSERT INTO credit_ledger_entries (id, user_id, lot_id, reservation_id, entry_type, delta_available, delta_reserved, reference_type, reference_id, idempotency_key)
       VALUES (?, ?, ?, ?, 'release', ?, ?, ?, ?, ?)
       ON CONFLICT (idempotency_key) DO NOTHING`,
      [
        uid('led'),
        params.userId,
        lid,
        resRow.id,
        amt,
        -amt,
        resRow.operation_type,
        resRow.operation_id,
        `rel:${params.idempotencyKey}:${lid}`,
      ],
    );
  }

  await tx.run(
    `UPDATE credit_accounts
     SET available_balance = available_balance + ?, reserved_balance = reserved_balance - ?, updated_at = NOW()
     WHERE user_id = ?`,
    [resRow.reserved_credits, resRow.reserved_credits, params.userId],
  );

  await tx.run(
    `UPDATE credit_reservations SET status = 'released', settled_credits = 0, updated_at = NOW() WHERE id = ?`,
    [resRow.id],
  );

  return await tx.get<Record<string, any>>(`SELECT * FROM credit_reservations WHERE id = ?`, [resRow.id]);
}

export async function releaseReservation(params: { reservationId: string; userId: string; idempotencyKey: string }) {
  return withOptionalTransaction(
    undefined,
    { tenantId: params.userId, userId: params.userId, roleContext: 'api', purpose: 'release_reservation' },
    (tx) => releaseReservationTx(tx, params),
  );
}

export async function settleReservationTx(
  tx: TxClient,
  params: {
    reservationId: string;
    userId: string;
    idempotencyKey: string;
    settledCredits?: number;
  },
) {
  const caps = await detectR1SchemaCapabilities(tx);
  if (caps.hasPartialCreditSettleRpc) {
    const resCheck = await tx.get<{ reserved_credits: number; operation_type: string; operation_id: string }>(
      `SELECT reserved_credits, operation_type, operation_id FROM credit_reservations WHERE id = ? AND user_id = ?`,
      [params.reservationId, params.userId],
    );
    if (!resCheck) throw new CreditConflictError('Credit reservation not found', 404);
    const targetCredits = params.settledCredits ?? resCheck.reserved_credits;
    const rpcRes = await tx.get<Record<string, any>>(
      `SELECT * FROM settle_credit_reservation(?, ?, ?, ?, ?)`,
      [params.reservationId, params.userId, targetCredits, resCheck.operation_type, resCheck.operation_id],
    );
    if (rpcRes) return rpcRes;
  }

  await tx.get(`SELECT * FROM credit_accounts WHERE user_id = ? FOR UPDATE`, [params.userId]);
  const resRow = await tx.get<{
    id: string;
    user_id: string;
    status: string;
    reserved_credits: number;
    settled_credits: number;
    lot_allocations: Array<{ lot_id: string; credits: number }> | string;
    operation_type: string;
    operation_id: string;
  }>(
    `SELECT * FROM credit_reservations WHERE id = ? AND user_id = ? FOR UPDATE`,
    [params.reservationId, params.userId],
  );
  if (!resRow) throw new CreditConflictError('Credit reservation not found', 404);

  const settleTarget = params.settledCredits ?? resRow.reserved_credits;
  if (!Number.isInteger(settleTarget) || settleTarget < 0 || settleTarget > resRow.reserved_credits) {
    throw new CreditConflictError(
      `settledCredits (${settleTarget}) must be an integer between 0 and reserved_credits (${resRow.reserved_credits})`,
      400,
    );
  }

  if (resRow.status === 'settled') {
    if (Number(resRow.settled_credits) === settleTarget) {
      return resRow;
    }
    throw new CreditConflictError('Credit reservation already settled with a different amount', 409);
  }
  if (resRow.status !== 'reserved') {
    throw new CreditConflictError(`Cannot settle reservation in status ${resRow.status}`, 409);
  }

  const allocations: Array<{ lot_id?: string; lotId?: string; credits?: number; amount?: number }> =
    typeof resRow.lot_allocations === 'string'
      ? JSON.parse(resRow.lot_allocations)
      : (resRow.lot_allocations ?? []);

  let remainingToSettle = settleTarget;
  const unusedCredits = resRow.reserved_credits - settleTarget;

  for (const alloc of allocations) {
    const lid = alloc.lot_id ?? alloc.lotId!;
    const allocAmt = alloc.credits ?? alloc.amount ?? 0;
    const consume = Math.min(allocAmt, remainingToSettle);
    const releaseBack = allocAmt - consume;
    remainingToSettle -= consume;

    await tx.get(`SELECT id FROM credit_lots WHERE id = ? FOR UPDATE`, [lid]);
    await tx.run(
      `UPDATE credit_lots
       SET reserved_credits = reserved_credits - ?, available_credits = available_credits + ?, updated_at = NOW()
       WHERE id = ?`,
      [allocAmt, releaseBack, lid],
    );

    if (consume > 0) {
      await tx.run(
        `INSERT INTO credit_ledger_entries (id, user_id, lot_id, reservation_id, entry_type, delta_available, delta_reserved, reference_type, reference_id, idempotency_key)
         VALUES (?, ?, ?, ?, 'settle', 0, ?, ?, ?, ?)
         ON CONFLICT (idempotency_key) DO NOTHING`,
        [
          uid('led'),
          params.userId,
          lid,
          resRow.id,
          -consume,
          resRow.operation_type,
          resRow.operation_id,
          `set:${params.idempotencyKey}:${lid}`,
        ],
      );
    }
    if (releaseBack > 0) {
      await tx.run(
        `INSERT INTO credit_ledger_entries (id, user_id, lot_id, reservation_id, entry_type, delta_available, delta_reserved, reference_type, reference_id, idempotency_key)
         VALUES (?, ?, ?, ?, 'release', ?, ?, ?, ?, ?)
         ON CONFLICT (idempotency_key) DO NOTHING`,
        [
          uid('led'),
          params.userId,
          lid,
          resRow.id,
          releaseBack,
          -releaseBack,
          resRow.operation_type,
          resRow.operation_id,
          `setrel:${params.idempotencyKey}:${lid}`,
        ],
      );
    }
  }

  await tx.run(
    `UPDATE credit_accounts
     SET reserved_balance = reserved_balance - ?, available_balance = available_balance + ?, updated_at = NOW()
     WHERE user_id = ?`,
    [resRow.reserved_credits, unusedCredits, params.userId],
  );

  await tx.run(
    `UPDATE credit_reservations SET status = 'settled', settled_credits = ?, updated_at = NOW() WHERE id = ?`,
    [settleTarget, resRow.id],
  );

  return await tx.get<Record<string, any>>(`SELECT * FROM credit_reservations WHERE id = ?`, [resRow.id]);
}

export async function settleReservation(params: {
  reservationId: string;
  userId: string;
  idempotencyKey: string;
  settledCredits?: number;
}) {
  return withOptionalTransaction(
    undefined,
    { tenantId: params.userId, userId: params.userId, roleContext: 'api', purpose: 'settle_reservation' },
    (tx) => settleReservationTx(tx, params),
  );
}

export async function expireStaleReservationsTx(tx: TxClient): Promise<number> {
  // Never expire a reservation attached to an active non-terminal render job.
  const staleRows = await tx.all<{ id: string; user_id: string }>(
    `SELECT cr.id, cr.user_id
     FROM credit_reservations cr
     WHERE cr.status = 'reserved'
       AND cr.expires_at IS NOT NULL
       AND cr.expires_at <= NOW()
       AND NOT EXISTS (
         SELECT 1 FROM render_jobs rj
         WHERE (rj.credit_reservation_id = cr.id OR rj.id = cr.operation_id)
           AND rj.user_id = cr.user_id
           AND rj.status IN (
             'queued','validating','preparing','aligning','planning',
             'storyboarding','rendering','mixing','mastering','quality_checking','uploading'
           )
       )`,
  );

  let count = 0;
  for (const row of staleRows) {
    await releaseReservationTx(tx, {
      reservationId: row.id,
      userId: row.user_id,
      idempotencyKey: `expire:${row.id}`,
    });
    count++;
  }
  return count;
}

export async function expireStaleReservations(): Promise<number> {
  // Enumerate candidate tenants outside or via system/admin tx safely per tenant so RLS is satisfied.
  const candidates = await withOptionalTransaction(
    undefined,
    { tenantId: null, userId: null, roleContext: 'admin', purpose: 'list_stale_reservations' },
    async (tx) => {
      return tx.all<{ id: string; user_id: string }>(
        `SELECT cr.id, cr.user_id
         FROM credit_reservations cr
         WHERE cr.status = 'reserved'
           AND cr.expires_at IS NOT NULL
           AND cr.expires_at <= NOW()
           AND NOT EXISTS (
             SELECT 1 FROM render_jobs rj
             WHERE (rj.credit_reservation_id = cr.id OR rj.id = cr.operation_id)
               AND rj.user_id = cr.user_id
               AND rj.status IN (
                 'queued','validating','preparing','aligning','planning',
                 'storyboarding','rendering','mixing','mastering','quality_checking','uploading'
               )
           )`,
      );
    },
  );

  let count = 0;
  for (const row of candidates) {
    await withOptionalTransaction(
      undefined,
      { tenantId: row.user_id, userId: row.user_id, roleContext: 'api', purpose: 'expire_stale_reservation' },
      async (tx) => {
        const current = await tx.get<{ status: string }>(
          `SELECT status FROM credit_reservations WHERE id = ? AND user_id = ?`,
          [row.id, row.user_id],
        );
        if (current?.status === 'reserved') {
          await releaseReservationTx(tx, {
            reservationId: row.id,
            userId: row.user_id,
            idempotencyKey: `expire:${row.id}`,
          });
          count++;
        }
      },
    );
  }
  return count;
}
