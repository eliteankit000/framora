# FRAMORA — Billing, Credits, Cost Accounting and Profitability Specification

> **Status: INCOMPLETE — source-reconciled draft.** The original FRAMORA planning conversation is not available in this workspace. This document is grounded in accessible project documents and the inspected repository snapshot. All unapproved commercial values remain open; this document does not authorize paid billing.

## 1. Document Information

| Field | Value |
|---|---|
| Canonical path | `docs/billing/BILLING_AND_CREDITS_SPEC.md` |
| Product | FRAMORA — Where Ideas Become Motion |
| Legacy identifiers | VISTOON; preserve compatibility until an approved migration |
| Prepared | 2026-11-24 |
| Market | India and international |
| Preferred display currency | USD direction; market and settlement support remain open |
| Scale objective | 100,000 registered users; not a concurrency guarantee |
| Public launch target | 2027-01-01; target only |
| Scope | Documentation only; no payment/billing code changed |
| Status | Incomplete pending original conversation and owner decisions |

**Status terms:** CONFIRMED = explicit in accessible approved sources; PROPOSED = recommendation; ILLUSTRATIVE = hypothetical; UNVERIFIED = requires evidence; OPEN = owner decision required; IMPLEMENTED = source code evidence; NOT IMPLEMENTED = not found in inspected snapshot.

## 2. Executive Summary

FRAMORA requires two connected but separate systems:

1. **Customer billing and credit accounting:** plans, entitlements, subscriptions, payments, invoices, credit lots, reservations, consumption, refunds and customer history.
2. **Internal cost and profitability accounting:** AI/provider usage, image/voice/transcription cost, rendering, storage, bandwidth, payment fees, refunds/chargebacks, infrastructure allocation and contribution margin.

The systems connect through immutable references and reconciled events. Customer credits are not money, revenue, provider cost, cash or profit.

**Confirmed direction from the accessible PRD:** subscription plans, monthly generation-credit allocations, optional purchased top-ups, monthly credits consumed before purchased top-ups, reservations before expensive work, settlement against actual usage, and no treatment of unused credits as earned profit. Exact prices, included credits, provider, currencies, countries, expiry, refunds, tax and top-up policy remain open.

**Current implementation:** SQLite `usage_records` exist, including `kind`, `quantity`, `unit`, `cost_usd`, metadata and timestamp. The script route records a usage event and code-supplied cost estimate. The plan endpoint is beta/planned display only. No payment provider, webhook, subscription lifecycle, customer credit account, credit lots, reservation, settlement, refund or immutable credit ledger was found. No complete provider-cost ingestion/reconciliation was found. Billing is **NOT IMPLEMENTED** in the inspected snapshot.

Recommended design: provider-independent payment adapters; server-authoritative plans and entitlements; integer credit units; exact decimal or minor-unit money; versioned price and rate catalogs; atomic reservations; append-only ledger; separate provider-cost records; outbox/inbox processing; reconciliation and emergency spend controls.

This specification does not establish that FRAMORA is profitable. Actual provider invoices, cost-per-output, user usage distributions, churn, CAC, payment fees, tax treatment and fixed operating expenses are not available.

## 3. Business Objectives and Profitability Principles

- Every paid plan and generation feature must have measurable unit economics.
- Every expensive operation must have a bounded maximum cost or approved risk policy.
- Reserve eligible credits before dispatch; never rely on a frontend balance.
- Track actual provider/worker cost independently from customer credit charge.
- Include payment fees, refunds, chargebacks, storage, bandwidth and variable support costs.
- Free users require explicit resource limits and budget ceilings.
- Failed jobs retain internal cost evidence; customer treatment follows published policy.
- Concurrent operations must not overspend.
- Historical prices, rates, entitlements and ledger entries must be immutable.
- Identify loss-making plans, features, profiles and customer cohorts.
- No unlimited expensive generation by default.
- No price or credit changes that silently violate existing customer commitments.
- No profitability claim without reconciled operating data.

| Objective | Control | Evidence |
|---|---|---|
| Avoid negative margin | Price floor and cost distribution | Versioned cost model + actual usage |
| Prevent overspend | Operation/user/provider/global caps | Admission and budget events |
| Prevent double spend | Atomic locks + idempotency | Concurrency test |
| Preserve financial truth | Separate revenue, credit, cost and cash records | Reconciliation |
| Protect customer trust | Preflight estimate and usage history | Customer-facing record |

## 4. Source Documents and Assumptions

| Source | Availability / finding |
|---|---|
| Original FRAMORA planning conversation | Unavailable; highest-priority source; export required |
| `PRD.md` | Inspected; confirms subscription + monthly credits + optional top-ups; prices/policies open |
| `FEATURES.md` | Inspected; feature and requirement inventory |
| `ARCHITECTURE.md` | Inspected; current and target architecture |
| `docs/architecture/SYSTEM_DESIGN.md` | Inspected |
| `docs/SECURITY.md` | Inspected; payment/credit integrity and release gates |
| `docs/database/DATABASE_SCHEMA.md` | Inspected; proposed billing entities |
| `docs/api/API_SPEC.md` | Inspected; billing API gaps |
| `docs/video/VIDEO_PIPELINE_AND_RENDERER_SPEC.md` | Inspected; render lifecycle and cost attribution |
| `docs/ai/AI_PROVIDER_SPEC.md` | Inspected; AI usage/cost and credit separation |
| `docs/planning/IMPLEMENTATION_PLAN.md` | Inspected; billing blockers and roadmap |
| Application repository | Read-only inspected |
| Live payment/provider accounts | Unavailable |
| Production invoices and usage distributions | Unavailable |

### 4.1 Confirmed versus open

| Topic | Confirmed | Open |
|---|---|---|
| Revenue model | Subscription + monthly generation credits + optional top-ups | Plan names/prices/intervals |
| Consumption | Monthly credits before purchased top-ups | Promotional/trial ordering, top-up expiry |
| Reservation | Reserve before expensive work; settle actual | Conversion and failure policy |
| AI | Anthropic premium class for complex tasks; ElevenLabs intended voice candidate | Exact model, rate card, image/transcription provider |
| Rendering | Deterministic cloud renderer, not AI video generation | Measured cost per profile |
| Payments | Must be secure before paid launch | Provider, countries, methods, fees |
| Tax/refunds | Must be reviewed | Exact policy and legal treatment |

### 4.2 Repository evidence

- `server/db.ts` defines `usage_records`; it is telemetry, not a wallet.
- `server/routes/projects.ts` records script generation and a small estimated cost.
- `server/routes/render.ts` shows beta/planned plan descriptions and usage summaries.
- `docs/api/API_SPEC.md` reports no payment, subscription, webhook or credit-ledger APIs.
- `docs/database/DATABASE_SCHEMA.md` labels billing entities PROPOSED.
- `server/lib/llm.ts` supports local deterministic output and optional OpenAI/Anthropic text adapters; no full normalized cost reconciliation.
- No verified image, ElevenLabs, transcription, alignment or embedding integration found.
- Current render path is deterministic Python/Pillow/FFmpeg with an in-process SQLite worker; no production worker fleet or object storage evidence.

### 4.3 Assumptions

All numerical financial examples are illustrative. USD display preference does not guarantee USD presentment/settlement in all markets. Vendor list prices do not equal FRAMORA's negotiated fee. Legal classification of prepaid credits, revenue recognition, tax and refunds require qualified professional advice. No plan price, credit allocation, expiration, refund policy or provider is approved here.

## 5. FRAMORA Revenue Model

### 5.1 Core model

Subscription entitlements + monthly generation-credit lots + optional one-time top-up lots. A verified subscription period grants access and a separate credit lot. Top-ups are one-time purchases and never silently renew.

### 5.2 Candidate plan catalog (not approved pricing)

| Candidate | Intended segment | Possible entitlement shape | Status |
|---|---|---|---|
| Free | Evaluation | Small low-cost access, strict storage/render limits | Proposed; allocation open |
| Starter | Individual creator | Limited monthly production capacity | Proposed |
| Creator | Frequent creator | Higher credit and selected premium features | Proposed |
| Pro | Professional creator | Higher concurrency and advanced controls | Proposed |
| Business | Small team/brand | Team features only if approved | Proposed; likely later |
| Enterprise | Larger organizations | Contracted capacity/support/invoicing | Proposed; later |

### 5.3 Other revenue streams

| Stream | Customer value | Cost driver/pricing unit | Margin/abuse risk | Complexity / phase |
|---|---|---|---|---|
| Top-up packs | More capacity without plan change | Credits per pack | Must survive worst-case operation mix; fraud/refunds | Medium; MVP only if approved |
| Premium render profile | Faster/higher-quality output | Worker resource seconds/profile | Compute spikes, queue monopolization | High; later |
| Premium voice | Voice choice | Characters/minutes/model | Vendor rates and rights | Medium; later |
| Image generation packs | Visual assets | Image count/size/model | Batch abuse | Medium; later |
| Extra storage | Retention | GB-month + egress | Storage hoarding | Medium; later |
| Team seats | Shared workflow | Seat-month | Collaboration/support complexity | High; post-MVP |
| Priority queue | Faster admission | Capacity reservation | Fairness and capacity risk | High; later |
| Enterprise | Custom controls/support | Committed spend + overage | Contract concentration | High; later |

### 5.4 Revenue recognition boundary

Payment capture, invoice, subscription service, credit grant and accounting revenue recognition are distinct. Store cash/payment facts, invoice facts, service period, credit events, refunds, tax and deferred/unearned balances separately. An accountant must approve recognition treatment for subscriptions, prepaid credits, unused credits, refunds and taxes.

## 6. Subscription Architecture

### 6.1 Domain objects

- **Plan:** versioned entitlement definition.
- **Price:** effective-dated commercial price by currency, interval, market and provider.
- **Subscription:** customer agreement and lifecycle.
- **Invoice/payment:** provider billing facts.
- **Entitlement snapshot:** immutable plan/limits for a service period.
- **Credit grant:** separate lot created only after the configured verified event.

Never derive historical entitlements from the current plan row.

### 6.2 Plan configuration

| Field | Rule |
|---|---|
| Plan ID/code/version | Stable ID; positive version; never repurpose code |
| Name/description | Customer display |
| Billing interval | month/year/one_time |
| Currency/price | ISO 4217 + exact amount |
| Monthly credits | Integer units |
| Active projects | Explicit integer or explicitly defined unlimited |
| File size/storage | Bytes, server-enforced |
| Render duration | Milliseconds |
| Resolution/FPS | Allowlisted profile |
| Concurrent renders | Per account |
| AI request limits | Count/window plus credit budget |
| Feature entitlements | Versioned schema, not frontend-only flags |
| Priority | Allowlisted class |
| Trial eligibility | Policy reference |
| Effective dates | Immutable history |
| Provider references | Opaque external IDs; never client authority |

### 6.3 Lifecycle states

`incomplete`, `trialing`, `active`, `past_due`, `paused`, `cancelled`, `expired`, `unknown`.

Record append-only subscription transitions. Provider event arrival order is not necessarily business-state order; reconcile canonical provider object state when events conflict.

### 6.4 Lifecycle rules

- Create checkout only after server validates plan, price, currency, account and market.
- Activate only after trusted provider confirmation.
- Grant monthly credits once per subscription period using a unique period key.
- Renew with a new period snapshot and new lot.
- Apply upgrades/downgrades only under approved provider-supported proration/effective-date policy.
- Default downgrade to period end unless owner approves otherwise.
- Cancellation stops future renewal; paid-through access remains unless lawful/security suspension applies.
- Payment failure moves to `past_due`; no unapproved credit grant.
- Expiration removes paid entitlements, not customer projects.
- Reactivation must not duplicate prior grants.
- Trial conversion requires clear terms and required consent.

### 6.5 Grace periods/proration

OPEN. Provider capability is not FRAMORA policy. Store policy version, effective date and invoice lines. Never promise proration for unsupported payment methods.

## 7. Plan and Entitlement System

The backend computes access from authenticated account, verified subscription state, plan/price version, period snapshot, add-ons, risk/suspension state and global feature/budget controls. Frontend state is display-only.

Entitlements cover feature capabilities, quantitative limits, priority, retention/export, storage, duration, resolution, concurrency and cost caps. Null must not ambiguously mean unlimited. Plan permissions never override security, approval, provider allowlists or global kill switches. If a feature is temporarily disabled due to provider health/budget, communicate that independently of plan entitlement.

## 8. Credit System Architecture

A FRAMORA credit is an internal non-cash unit for eligible production operations. It is not redeemable cash, a provider token, a currency amount or a measure of provider expense. Legal treatment of prepaid credits requires jurisdictional review.

Keep two ledgers:
- Customer credit ledger: grants, reservations, consumption, release, refunds, expiry and adjustments by source lot.
- Internal cost ledger: provider usage, effective rates, measured compute/storage/bandwidth, payment fees and allocated infrastructure.

Core services: plan catalog, entitlement service, credit account/lot service, reservation/settlement service, ledger writer, usage ingestion, provider pricing registry, cost calculator, render attribution, payment adapter, webhook inbox, subscription reconciler, reconciliation and finance dashboard.

### 8.1 Credit sources

| Source | Lot | Authority | Expiry |
|---|---|---|---|
| Monthly subscription | `subscription_monthly` | Verified subscription period | Period expiry only per approved policy |
| Purchased top-up | `purchased_topup` | Verified captured payment | OPEN; do not invent |
| Promotion | `promotion` | Approved campaign | Published campaign terms |
| Trial | `trial` | Approved trial | Published trial policy |
| Admin adjustment | `adjustment` | Restricted audited approval | Explicitly recorded |

### 8.2 Balance

`available = eligible_grants - consumed - active_reservations - expired - revoked + eligible_reversals`

Derive from lots and ledger. Cache only as a projection; reconcile frequently. Negative balance is a critical invariant failure and blocks new expensive operations.

## 9. Credit Sources and Consumption Order

Mandatory order:
1. Eligible monthly subscription credits first.
2. Eligible purchased top-up credits second; earliest-expiring-first only if expiry is approved, otherwise deterministic FIFO.
3. Promotion/trial only under explicit published policy; do not silently consume them ahead of purchased lots.

An operation can allocate across lots; persist each lot allocation. Settlement consumes actual amount and releases unused reservation to original lots. Monthly grant idempotency key must bind subscription + period + grant type. Top-up expiry is OPEN. Never silently expire, transfer or cash out credits.

## 10. Credit Conversion and Pricing Policy

Use a versioned operation pricing policy: operation/profile, cost components, expected cost distribution/confidence, risk buffer, target contribution margin, charge formula, caps, rounding, effective dates and approver.

Let:
- `C_expected` = expected variable cost in accounting currency;
- `B_risk` = approved variance/retry buffer;
- `M_target` = target contribution margin fraction, between 0 and 1;
- `V_credit` = internal allocation basis for one credit under a specific commercial version.

`P_floor = (C_expected + B_risk) / (1 - M_target)`

`credits = ceil(P_floor / V_credit)`

This is a price-floor model, not a statement that credits are cash. For subscriptions, allocation basis must account for the value of other plan benefits and expected operation mix.

**Illustrative only:** expected cost `$0.40`, buffer `$0.05`, target margin `60%`: price floor = `($0.40+$0.05)/(1-.60) = $1.125`. If a future approved allocation basis were `$0.01/credit`, reservation would be 113 credits. Neither number is approved FRAMORA policy.

At settlement use actual provider/worker cost for internal accounting. Customer charge follows disclosed policy and cannot exceed authorized reservation without explicit consent. Missing rates are not zero. Credits use integer arithmetic; money uses exact decimal/minor units. Aggregate precision before rounding.

## 11. Credit Reservation and Settlement

Sequence:
1. Authenticate and resolve account/tenant server-side.
2. Verify account risk state and subscription/entitlement.
3. Validate operation parameters and resource bounds.
4. Estimate worst-credible cost and customer charge.
5. Check operation/user/project/provider/global budgets.
6. Lock account and eligible lots in a DB transaction.
7. Verify available eligible credits.
8. Insert reservation with lot allocations, generation operation and outbox event using unique idempotency key.
9. Commit before dispatch.
10. Ingest trusted actual usage/cost.
11. Calculate final charge within authorized cap.
12. Settle consumption and release unused credits atomically.
13. Append immutable ledger events.
14. Reconcile asynchronously.

Invariants:
- No dispatch without committed reservation.
- No reservation without entitlement and budget approval.
- No duplicate reservation for same operation/idempotency key.
- No negative lot/account balance.
- No settlement above authorized cap.
- No double settle/release.
- Every transaction references a ledger event.
- Retries retain per-attempt cost but one logical final settlement.

| Failure | Customer handling | Internal accounting |
|---|---|---|
| Validation before dispatch | Release all | No provider cost |
| Provider rejects before billable work | Release all unless provider confirms charge | Record actual provider response |
| Provider accepted, response lost | Hold and reconcile; no blind retry | Cost provisional |
| Worker fails before compute | Release all | Record attempt |
| Worker fails after compute | Apply disclosed failure policy | Retain measured cost |
| Partial output | Policy-based partial charge/refund | Preserve partial QA/cost |
| Cancellation | Settle eligible incurred charge, release rest | Preserve compute/provider usage |
| QA failure | No `COMPLETE`; policy-based credit treatment | Preserve failed render cost |
| Delayed provider usage | Hold within authorized cap | Mark provisional/unreconciled |

## 12. Immutable Credit Ledger

Append-only entries and source lots. Suggested fields: transaction ID, account, owner, lot, source, transaction type, signed integer delta, operation/reservation/payment reference, idempotency key, reversal reference, reason, actor, policy version, timestamp and versioned metadata.

Types: `subscription_allocation`, `topup_allocation`, `promotion_allocation`, `trial_allocation`, `reservation`, `consumption`, `reservation_release`, `refund`, `expiration`, `revocation`, `admin_adjustment`, `reversal`.

Choose one canonical reservation accounting model. Recommended: reservation table + lot allocation table represent holds; ledger records grants, consumption, expiry and compensating entries. Available balance subtracts active holds exactly once.

No update/delete of posted entries. Corrections use compensating entries. Admin adjustments require reason, actor, ticket and dual approval above a threshold. No direct balance editing. Finance retention policy governs deletion; account deletion must not erase records legally required to be retained.

Reconcile ledger-derived balance, lot cache, reservation aggregate and account projection. Negative balance or unexplained payment/credit mismatch is CRITICAL and blocks further grants/dispatch.

## 13. AI Feature Cost Model

Track provider, model/version, task, input/output/cached tokens, audio/image usage, request IDs, attempts, status, latency, effective rate version, estimated/actual cost, currency/FX, operation/project, reservation and cache status.

| Feature | Cost unit | Trusted source | Controls |
|---|---|---|---|
| Script generation/rewrite | Input/output tokens | Backend gateway/provider usage | Token/output caps |
| Content analysis | Tokens/audio seconds | Gateway/provider | Context and rate limits |
| Scene planning/repair | Tokens/attempt | Gateway | Scene count, bounded repair |
| Image generation/edit | Image count/size/model | Approved image provider | Allowlisted sizes and batch cap |
| Voice generation | Characters/seconds/model | Voice provider usage | Character cap, voice allowlist |
| Transcription | Audio duration | Provider usage | Duration/format cap |
| Forced alignment | Audio duration/compute | Worker telemetry | CPU/time cap |
| Embeddings/search | Tokens/vector count | Provider usage | Batch/storage cap |

Provider rate registry includes provider/model/capability, rate dimension/unit, input/output/cached rates, image/audio rates, minimum billing unit, currency, effective dates, source URL, retrieval date, contract/region tier and approval. Missing rate blocks or uses a specifically approved conservative budget.

Current PRD direction: Anthropic premium class for complex scripts/storytelling/scene JSON/planning when enabled; lightweight tasks may use deterministic/cost-effective paths; ElevenLabs is intended voice candidate. Current integration does not normalize complete usage/cost. No verified image, voice, transcription or alignment adapter was found. Do not allocate internal Claude Code subscriptions as customer production cost.

## 14. Video Rendering Cost Model

Drivers: output duration, resolution/pixel count, FPS, composition/style complexity, layers/effects, CPU/memory class, worker seconds, temporary disk, encoder settings, attempts, storage and egress.

Per attempt capture job/attempt IDs, tenant/project, plan hash, renderer digest/version, style/composition, output profile, worker class, wall/CPU time, peak memory, disk/input/output bytes, retries/failure, QA result and cost policy version.

| Model | Benefit | Weakness | Assessment |
|---|---|---|---|
| Per render | Simple | Ignores duration/profile variance | Only bounded profile |
| Per output minute | Predictable | Ignores resolution/complexity | Candidate base unit |
| Resolution credits | Captures pixel workload | Ignores FPS/effects | One pricing dimension |
| Complexity tier | Simple UX | Needs measured boundaries | Useful tier |
| Hybrid | Captures duration + profile + complexity | More complex UX | Recommended candidate pending benchmarks |

Candidate formula: `base_profile_units × output_duration × complexity_factor`, calibrated against measured worker cost. Customer sees estimate before render; actual compute cost is recorded after.

Controls: hard duration/resolution/FPS/scene/asset caps; per-user concurrency; global admission; per-render cost ceiling; bounded retries; cancellation; temporary disk quota; isolated non-root worker; no provider/payment secrets in workers; QA required before `COMPLETE`.

## 15. Storage and Bandwidth Cost Model

Track source/intermediate/final GB-month, thumbnails, backup overhead, CDN/egress GB, object operations and orphaned temporary bytes. Attribute direct costs to tenant/project where possible; allocate shared costs with a documented driver. Distinguish logical from billed bytes. Controls: upload limits, private storage, plan quotas, lifecycle rules, orphan cleanup, egress alerts and short-lived scoped links. No storage add-on until retention/deletion policy is approved.

## 16. Provider Cost Integration

Trusted usage originates from backend adapters, verified provider events/APIs/invoices or worker telemetry. Cost records include internal ID, provider/external request ref, account/project/job, task/model, usage dimensions, estimated/actual/reconciled state, pricing version, provider currency amount, FX source/rate/time, accounting-currency amount, attempt, timestamps and reconciliation status.

Store estimate as provisional; ingest actual later by request ID; deduplicate; append corrections rather than overwrite; mark unreconciled if missing. Never infer zero cost. Separate directly measured costs from allocated shared costs.

## 17. Unit Economics

Definitions:
- Gross billings: amounts invoiced/charged, using a consistent management definition.
- Gross revenue: recognized subscription/add-on revenue under accountant-approved policy.
- Net revenue: `GR - refunds - discounts - applicable pass-through taxes` (avoid double-subtracting taxes already excluded).
- Variable cost: `C_AI + C_Voice + C_Images + C_Transcription + C_Render + C_Audio + C_Storage + C_Bandwidth + C_Payment + C_RefundLoss + C_Other`.
- Contribution margin: `CM = NR - VC`.
- Contribution margin %: `CM / NR × 100`, only if NR > 0.
- Operating profit: `OP = NR - VC - FixedOperatingExpenses`.
- Operating profit %: `OP / NR × 100`, only if NR > 0.

Gross margin is net revenue less cost of revenue under accounting policy. Contribution margin subtracts variable costs. Operating profit additionally subtracts fixed/semi-fixed expenses. Revenue minus AI API cost is not profit.

Metrics:
- MRR = monthly normalized recurring subscription revenue; report top-ups separately.
- ARR = MRR × 12 with accounting policy applied.
- ARPPU = revenue / average paying users.
- ARPU = revenue / average active users.
- CAC = attributable acquisition spend / new paying customers.
- LTV = expected lifetime contribution, not gross billings.
- LTV/CAC = LTV / CAC.
- Payback = CAC / monthly contribution per acquired customer.
- Credit utilization = consumed / eligible granted credits.
- Cost per completed video = attributable variable production cost / QA-passed videos.
- Cost per output minute = render cost / validated output minutes.
- Refund rate = refund amount / gross charges for a defined cohort/window.
- Churn = lost customers or recurring revenue / opening cohort base.

Customer contribution must account for direct and allocated variable costs. Use p90/p95/p99 usage distributions, not only averages.

## 18. Profitability Targets and Margin Controls

No numeric margin target is approved by PRD. Suggested review starting points, not approved KPIs:

| Control | Suggested threshold | Reason/evidence |
|---|---:|---|
| Plan contribution floor | 50% steady-state planning target | Room for overhead/volatility; validate cohort data |
| Operation target margin | 60% planning target | Risk buffer; validate benchmark |
| Cost estimate variance | >20% alert | Detect drift |
| Provider rate change | >5% review trigger | Recompute price floors |
| Daily/global budget | 70% warning, 90% critical, 100% stop | Avoid surprise exposure |

When feature becomes loss-making: pause promotion/new sales, inspect costs and mix. Provider prices rise: version rates and simulate; switch only to approved equivalent. Heavy use: enforce published limits; no retroactive hidden charges. Render spike: reduce admission or disable affected profile with notice. Fee increase: recalculate market economics. Margin below floor: stop new sales or feature admission after owner/legal review. Never silently change existing entitlements.

## 19. Payment Provider Architecture

Public vendor pages checked 2026-11-24; account eligibility and final contract fees remain unverified.

| Provider | India/global fit | Subscription support | Public fee evidence | Caveats | Assessment |
|---|---|---|---|---|---|
| Razorpay | India-first; international methods require eligibility/activation | Vendor markets cards, UPI AutoPay, eMandate and recurring billing | Public pricing page displays 2% standard; international page displays 3%; subscription page shows a separate 0.5% subscription add-on/offer | Method/currency/settlement/FX restrictions and account-specific rates; verify in writing | Best first evaluation for India domestic |
| Stripe | India is invite-only/preview per official support; broad global ecosystem | Stripe Billing/subscriptions; India feature availability differs | India pricing page displays domestic/international card tiers; additional FX fees may apply | Invite, entity eligibility, export documentation, local method limitations | Conditional on India onboarding |
| Paddle | SaaS Merchant of Record, supports many countries subject to exclusions | SaaS subscriptions/checkout; confirm exact model | Public page displays 5% + $0.50 standard checkout fee | Supplier onboarding, product acceptance, payout/withholding terms and credit pack approval | Strong global MoR candidate if accepted |

Official references:
- Stripe India availability/international: https://support.stripe.com/questions/accepting-international-payments-from-stripe-accounts-in-india
- Stripe India pricing: https://stripe.com/in/pricing
- Stripe India methods/business eligibility: https://support.stripe.com/questions/supported-payment-methods-currencies-and-businesses-for-stripe-accounts-in-india
- Razorpay pricing: https://razorpay.com/pricing/
- Razorpay international: https://razorpay.com/international/
- Razorpay subscriptions: https://razorpay.com/subscriptions/
- Razorpay international subscriptions: https://razorpay.com/blog/international-subscriptions-india/
- Paddle supplier countries: https://www.paddle.com/help/start/account-verification/which-countries-are-supported-by-paddle
- Paddle customer countries/tax: https://developer.paddle.com/concepts/sell/supported-countries-locales/
- Paddle pricing: https://www.paddle.com/pricing
- Paddle terms: https://www.paddle.com/legal/terms

**Recommendation:** evaluate Razorpay for domestic India, Paddle for global MoR/tax simplification, and Stripe only if India invite/eligibility is secured. Do not lock architecture or declare a winner before merchant onboarding, contract, payment method, settlement, refund and sandbox tests. Use one primary provider for MVP; dual-provider complexity is not justified without evidence.

Adapter capabilities: create customer/checkout, verify payment, create/change/cancel subscription where supported, fetch canonical payment/subscription/invoice, refund, verify webhook, normalize events and fetch settlement/fee details. Adapter never allocates credits or decides entitlement. Billing domain owns state.

## 20. Payment and Webhook Security

Checkout amount/currency/plan/pack are server-derived. Hosted checkout preferred; never store PAN/CVV. Redirect success is not payment proof.

Webhook sequence:
1. Receive raw body over TLS.
2. Verify provider signature with documented algorithm.
3. Validate timestamp/replay window where supported.
4. Persist provider event ID, payload hash, received time and verification state.
5. Deduplicate unique `(provider,event_id)`.
6. Acknowledge after durable receipt per provider contract.
7. Process asynchronously.
8. Apply state and financial side effect transactionally/outbox.
9. Reconcile canonical provider state for ambiguous/out-of-order events.
10. Retain minimal redacted audit evidence.

Webhook endpoint uses signature authentication, not user cookies. Rotate secrets; isolate test/live; cap body/time; reject unknown account/environment; never log secrets/payment data; restrict refunds/adjustments; reconcile missing events. Delayed events must not downgrade canonical captured state.

## 21. Subscription Lifecycle

```mermaid
stateDiagram-v2
    [*] --> incomplete
    incomplete --> trialing: approved trial
    incomplete --> active: payment verified
    incomplete --> past_due: payment failed
    trialing --> active: verified conversion
    trialing --> expired: trial ends
    active --> active: renewal paid
    active --> past_due: renewal failed
    past_due --> active: payment recovered
    active --> cancelled: cancel at period end
    active --> paused: approved pause
    paused --> active: reactivated
    cancelled --> expired: paid period ends
```

| State | New paid work | Existing projects | Credit grant |
|---|---|---|---|
| incomplete | Deny except checkout | Retain | None |
| trialing | Approved trial only | Retain | Trial lot only if approved |
| active | Within entitlements | Retain | Once per verified period |
| past_due | Apply approved grace; default fail-closed after grace | Retain | No grant absent verified payment |
| paused | Deny/limit per policy | Retain | Only if contract says |
| cancelled | Through paid-through end | Retain | No future grant after end |
| expired | Free entitlement only if applicable | Retain per policy | None |
| unknown | Fail closed for expensive work | Retain | None pending reconciliation |

Top-up usability after cancellation remains open. Do not silently confiscate purchased credits.

## 22. Top-Up and Add-On Purchases

Server-defined pack, version, price, currency, market and risk check; checkout idempotency; verified captured payment; one `purchased_topup` lot; unique purchase reference; customer history; refunds/chargebacks as compensating events. Pack fields: code/version, credits, price/currency/market, effective dates, eligibility, velocity limits, policy version and margin evidence. Minimum/maximum/expiry are open. Minimum price must account for fixed transaction fee.

## 23. Free Plan and Trial Economics

Free tier is a controlled acquisition cost, not unlimited free infrastructure. Consider low-cost script/planning access, limited credits, watermark/short duration/low resolution, limited projects/storage, one concurrent render or no free render, verification and rate limits. Each is proposed pending approval.

Track cost per registration, activation, first output, free cohort, conversion by acquisition channel, support and abuse cost. Do not assume a conversion rate. Trial must have clear duration/renewal/consent; no hidden auto-charge. Use privacy-proportionate risk signals, not invasive fingerprinting without legal review.

## 24. Refunds and Disputes

Commercial refund rights are not defined here; legal review required. Distinguish monetary refund, credit refund, reservation release, promotional reversal, chargeback and adjustment. Record original payment/invoice, requested/approved amount, currency, reason, provider refund ID, actor/approver, status and compensating credit reference.

For failed generation, classify pre-dispatch, ambiguous provider acceptance, partial result, render failure before/after compute, QA failure, cancellation and duplicate operation. Customer charge follows disclosed policy and actual incurred usage where permitted. Refund does not erase provider cost. Chargeback records preserve evidence and original payment/ledger entries. Do not confiscate unrelated customer property based only on a dispute.

## 25. Taxes and Global Currency

Store customer display, invoice/payment, provider settlement, provider cost and accounting currency separately. Record FX rate/source/time and both currency amounts. Use ISO 4217; do not assume all currencies have two decimal places. USD display does not imply USD settlement.

Support tax-inclusive/exclusive pricing, jurisdiction, customer tax status/ID, rate, amount, invoice lines and tax provider/MoR references. India GST/export and cross-border digital service obligations depend on entity, customer location, place of supply, registrations and transaction structure. No legal conclusion is made; obtain Indian CA and local tax/legal advice. MoR scope must be contract-verified and does not automatically remove corporate tax, withholding, payout or all GST obligations.

Accountant must define subscription revenue recognition, prepaid credit treatment, unused credit liability/breakage, tax payable, refunds/chargebacks, FX and provider cost accrual. Unused credits are not automatically profit.

## 26. Fraud and Abuse Prevention

| Threat | Control |
|---|---|
| Free trial farming | Verification, velocity caps, risk review |
| Multiple-account promotion abuse | Privacy-proportionate signals, eligibility rules |
| Stolen payment | Provider risk tools, 3DS/SCA where applicable |
| Chargeback abuse | Clear checkout terms, service evidence |
| Promo credit abuse | One-time grant keys, campaign eligibility |
| Credit manipulation | Server-only writes, RLS, immutable ledger |
| Concurrent overspend | Atomic locking and idempotency |
| Render abuse | Duration/profile/concurrency caps |
| API automation | Rate limits and anomaly detection |
| Refund exploitation | Velocity limits and audited review |

Risk actions: allow, step-up verification, rate-limit, hold review, deny, suspend. Provide reason codes/appeal. Do not automatically delete projects or confiscate purchased credits on a risk signal.

## 27. Database Schema Requirements

Existing `docs/database/DATABASE_SCHEMA.md` defines proposed, not implemented, entities: `billing_customers`, `plans`, `plan_prices`, `subscriptions`, `subscription_events`, `invoices`, `payments`, `webhook_events`, `credit_accounts`, `credit_lots`, `credit_reservations`, `credit_ledger_entries`, `ai_usage_records`, `provider_pricing_versions`.

Additional requirements:
- reservation-to-lot allocation relation for split reservations;
- operation-cost records for AI/render/storage/bandwidth/payment;
- customer credit pricing-policy versions separate from provider rate versions;
- subscription-period entitlement snapshots;
- refund/dispute and reconciliation records;
- transactional outbox for dispatch after reservation commit;
- RESTRICT foreign keys for financial history; no cascade deletion;
- unique constraints for all idempotency boundaries;
- tenant RLS and server-only financial writes.

Types: credits `bigint`; provider costs `numeric(20,6)`; payment amount `numeric(20,4)` or currency minor-unit integer; explicit ISO 4217 code; high-precision FX. Never float/double. Immutable: ledger, provider usage, referenced price/rate versions, invoice/payment facts. Projections may mutate but require event history.

User can read sanitized own billing data; no client writes. Finance views require separate role. Render workers cannot access payment secrets or unrestricted financial tables.

## 28. API Integration Requirements

Current API spec reports no subscription, checkout, payment verification, webhook or credit-ledger API. `/api/plans` is beta/planned display only. Do not claim target operations exist.

Target operations:
- list plans/prices;
- create checkout;
- read/cancel/change subscription;
- read credit balance/history;
- purchase top-up;
- read usage/billing history;
- request refund (review request, not immediate authority);
- provider webhook;
- restricted admin adjustment;
- finance-only cost/margin queries.

All amounts, plans, packs, credits and usage are server-derived. Mutations are idempotent. Payment requires provider verification. No direct frontend balance write. Webhooks use provider signatures, not user sessions. Finance endpoints are inaccessible to customers and render workers.

## 29. Financial Dashboard

Revenue: gross billings, recognized revenue, subscription/new/renewal/top-up, refunds, discounts, taxes, net revenue, cash and MRR/ARR.

Costs: AI/provider/model/task, voice/image/transcription, render profile/worker, storage/backup/CDN/egress, payment fees, FX/payout, refunds/chargebacks, shared infrastructure and fixed OPEX.

Profitability: gross/contribution margin, operating profit, plan/feature/cohort/region contribution, cost per video/minute/active user, heavy-tail usage, break-even, LTV/CAC and payback.

Credits: grants by source, reserved/consumed/released/refunded/expired, monthly vs top-up balance, promo/trial outstanding, utilization and ledger mismatches.

Never conflate cash collected, gross billings, recognized revenue, deferred/unearned revenue, tax payable, credit obligation, provider expense, contribution margin and operating profit.

## 30. Financial Scenario Modeling

All figures below are **ILLUSTRATIVE**, not actual FRAMORA pricing, forecast, margin target or performance.

Assumptions:
- monthly subscription + add-on billings per payer: `$30`;
- refunds/discount allowance: `3%`;
- payment fee planning allowance: `3.5%` (not a vendor quote);
- other variable delivery cost per payer: `$9`;
- free-user variable cost: `$0.10`;
- tax excluded;
- fixed OPEX varies by scenario;
- CAC and financing costs excluded.

Per payer: gross `$30`; refunds/discount `$0.90`; net revenue `$29.10`; payment allowance `$1.05`; other variable `$9`; contribution `$19.05`; contribution margin `65.46%`.

| Scenario | Registered | Paying | Conversion | Free | Gross billings | Net revenue | Payer variable costs incl fee | Free cost | Fixed OPEX | Operating result |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Small launch | 100 paying (registered base omitted) | 100 | N/A | 0 | $3,000 | $2,910 | $1,005 | $0 | $12,000 | **-$10,095** |
| Early scale | 1,000 paying (registered base omitted) | 1,000 | N/A | 0 | $30,000 | $29,100 | $10,050 | $0 | $12,000 | **$7,050** |
| Growth | 10,000 paying (registered base omitted) | 10,000 | N/A | 0 | $300,000 | $291,000 | $100,500 | $0 | $35,000 | **$155,500** |
| 100K registered | 100,000 | 5,000 | 5% | 95,000 | $150,000 | $145,500 | $50,250 | $9,500 | $25,000 | **$60,750** |

100K registered example: 5,000 × $30 = $150,000 gross; net after 3% = $145,500; payment allowance = $5,250; other paid delivery = $45,000; free cost = $9,500; contribution = $85,750; less $25,000 fixed OPEX = $60,750 operating result. This omits taxes, CAC, churn, financing, support tail, FX, unredeemed-credit accounting and cost variance.

Sensitivity:
- provider prices +25%: recompute price floors and route only to approved alternatives;
- render duration +50%: benchmark profile costs and adjust caps/pricing;
- refund allowance doubles: reduce net revenue and add refund fee exposure;
- conversion falls 5%→2%: free cohort costs persist while revenue drops;
- heavy users consume 3× average: model p95/p99, not averages;
- fees +1pp: reduce contribution;
- low utilization: not automatically profit; inspect activation and credit obligations;
- high utilization: stress-test cost mix/capacity;
- retries rise: cap and fix reliability.

Break-even: `N_paid × CM_user + N_free × CM_free >= F`. With illustrative `$19.05` payer contribution, `$12,000` OPEX and no free cohort: `ceil(12000/19.05)=630` payers. With 95,000 free at `$0.10` and `$25,000` OPEX: `ceil((25000+9500)/19.05)=1,812`. These are arithmetic examples only.

Highest sensitivity variables: render cost per completed output; voice/image provider costs; usage mix/credit utilization; conversion/retention; payment fees/refunds/FX; free cohort cost; support/infrastructure.

## 31. Spending Limits and Emergency Controls

Budgets: per operation, project, user/day/month, provider/model, render profile, global/day/month, free tier, retries, queue concurrency and resource class.

Admission:
1. verify entitlement and credits;
2. estimate worst-credible cost;
3. check operation/user/project/provider/global cap;
4. lock/reserve credits;
5. persist operation/outbox;
6. dispatch only after commit.

No trustworthy rate means fail closed or use an explicitly approved conservative budget. Proposed alert thresholds: 70% budget warning, 90% critical, 100% stop; owner approval required. Kill switches stop new admission without corrupting in-flight ledger transactions. In-flight work moves to truthful states and reconciles cost. Admin action is strongly authenticated, role-restricted, reasoned and audited.

## 32. Financial Reconciliation

Reconcile:
1. provider payments ↔ internal payment/invoice;
2. provider subscription ↔ internal state;
3. verified subscription period ↔ monthly grant;
4. top-up payment ↔ top-up lot;
5. ledger ↔ cached balance/lot projections;
6. AI usage ↔ internal usage/cost;
7. worker telemetry ↔ render cost;
8. operation ↔ reservation/settlement;
9. refund/chargeback ↔ original payment/credit reversals;
10. settlement/payout ↔ bank/accounting records.

States: `pending`, `matched`, `mismatch`, `missing_internal`, `missing_provider`, `needs_review`, `resolved`, `ignored_with_reason`.

Normalize provider reports, match IDs/idempotency/amount/currency, create discrepancy records, route by severity, resolve with compensating entries and reviewer evidence. Suggested operational cadence: webhook monitoring continuously; payment/subscription and ledger daily; provider usage at reporting cadence; financial close monthly. Exact SLAs open.

## 33. Observability and Audit

Metrics: payment success/failure; webhook lag/errors; subscription activation/renewal/churn; credit grants/reservations/settlement/release/refund; negative balances (zero allowed); estimate/actual variance; provider spend by model/task; render cost by profile; retry costs; storage/egress; net revenue/contribution/operating result; free cohort cost and conversion.

Audit events: checkout, payment, subscription, plan/price publication, credit grant/reserve/settle/release/refund/expiry/reversal, provider rate changes, cost adjustments, disputes, admin adjustments, budget changes and reconciliation resolutions. Include actor, role, tenant, timestamp, correlation ID, source event and reason; minimize PII.

## 34. Security Requirements

- Tenant-scope every billing read; cross-tenant access is critical.
- RLS and application authorization where supported.
- Financial writes are server/service-only.
- Append-only ledger and compensating entries.
- Provider signature verification, deduplication and replay protection.
- No client-supplied price, currency, balance, cost, usage or payment status.
- No direct admin balance mutation.
- Dual approval for high-value refunds/adjustments.
- Hosted payment collection; never store PAN/CVV.
- Managed secret custody, rotation, redaction and environment separation.
- Render workers have no payment/provider secrets or broad financial access.
- OWASP ASVS Level 2 target and project-specific CSRF/XSS/SSRF/SQLi/IDOR/BOLA/session/rate-limit controls.
- No paid launch with unresolved critical vulnerabilities; high findings block by default.

## 35. Testing Strategy

| Test ID | Scenario | Expected result |
|---|---|---|
| CR-001 | Verified monthly payment | One lot per subscription period |
| CR-002 | Duplicate renewal webhook | No duplicate grant |
| CR-003 | Monthly + top-up available | Monthly consumed first |
| CR-004 | Multiple expiring top-ups, policy approved | Eligible earliest-expiring lot first |
| CR-005 | Promo/trial order unapproved | Not consumed automatically |
| CR-006 | Concurrent reservations | No negative balance; only available amount reserved |
| CR-007 | Duplicate operation key | One reservation/effect |
| CR-008 | Actual below reservation | Settle actual, release remainder |
| CR-009 | Actual exceeds cap | No hidden excess charge |
| CR-010 | Worker crash after reserve | Outbox recovers once or safely releases |
| CR-011 | Provider accepted, response lost | Reconcile; no blind duplicate retry |
| CR-012 | No-cost failure | Full release |
| CR-013 | Cost-incurred failure | Policy-based customer treatment; internal cost retained |
| CR-014 | Refund | Compensating entries; original retained |
| CR-015 | Expiration | Only approved lot expires with ledger event |
| CR-016 | Admin adjustment | Authorized, reasoned, dual-approved above threshold |
| PAY-001 | Successful checkout | One verified payment/state/grant |
| PAY-002 | Redirect success without provider proof | No activation/grant |
| PAY-003 | Failed payment | No paid activation |
| PAY-004 | Duplicate webhook | One financial effect |
| PAY-005 | Invalid signature | Reject, no mutation |
| PAY-006 | Out-of-order events | Canonical provider state wins |
| PAY-007 | Renewal failure | Correct past-due state; no unapproved grant |
| PAY-008 | Cancellation | Paid-through access preserved; no future renewal |
| PAY-009 | Refund/chargeback | Linked, auditable reversal/dispute |
| PROF-001 | Operation cost above cap | Dispatch denied |
| PROF-002 | Plan below margin floor | Alert and sales/feature review |
| PROF-003 | High usage exceeds published cap | Enforce cap and log |
| PROF-004 | Provider rate change | New version; old records unchanged |
| PROF-005 | Estimate variance above threshold | Alert |
| PROF-006 | Daily/global budget reached | Stop new affected dispatch |
| PROF-007 | Retry storm | Bounded attempts and spend |
| REC-001 | Ledger vs cache mismatch | Discrepancy; freeze affected spend |
| REC-002 | Provider usage vs internal record | Match by request ID or flag |
| REC-003 | Render telemetry vs cost | Cost uses measured profile |
| REC-004 | Payment provider vs internal | Missing/mismatch flagged |
| REC-005 | Refund vs original | Amount/currency/reference match |
| SEC-BILL-001 | Unauthorized balance/invoice access | Denied without leakage |
| SEC-BILL-002 | Client changes credit amount/cost | Rejected/ignored; server authority |
| SEC-BILL-003 | Cross-tenant payment/ledger ID | Denied |
| SEC-BILL-004 | Forged/replayed webhook | No financial side effect |
| SEC-BILL-005 | User attempts admin adjustment | Denied and audited |
| SEC-BILL-006 | Direct DB balance write | Permission denied |

Every run records commit/archive fingerprint, environment, command, timestamp, result, artifact and reviewer. Existing tests do not prove billing because billing is not implemented.

## 36. Implementation Roadmap

No dates assigned.

### Phase 1 — Financial Foundation
Dependencies: original conversation, approved plan/price/credit/refund decisions, DB decision, legal/accounting advice.
Deliverables: domain model, plan/price/entitlement versions, credit account/lots/ledger, provider rate registry, cost model, migration proposal.
Acceptance: immutable versions, source-separated lots, integer credits, exact money.
Risks/tests: stored-value classification, migration/data loss; ledger invariants, RLS, transaction rollback.
DoD: reviewed ADR/schema/policies; no migration implied here.

### Phase 2 — Credit Engine
Dependencies: Phase 1, approved pricing/failure policy, operation IDs.
Deliverables: grants, top-ups, reservation, settlement, release, refund, expiry, outbox and reconciliation.
Acceptance: monthly-first order; no negative balance; idempotency; failed jobs retain cost evidence.
Tests: CR suite, concurrency and fault injection.
DoD: production-like DB tests and finance sign-off.

### Phase 3 — AI and Rendering Cost Integration
Dependencies: provider accounts/rates, AI gateway, renderer and measured worker benchmark.
Deliverables: usage ingestion, pricing versions, render telemetry, cost attribution, variance dashboard.
Acceptance: estimate/actual distinction; missing rate not zero; cost separate from credits.
Tests: provider usage, render benchmark, variance, budget controls.
DoD: reproducible representative cost report and finance review.

### Phase 4 — Payment Integration
Dependencies: provider selection/merchant approval, legal/tax/refund policy, Phase 1/2, secrets.
Deliverables: adapter, checkout, webhooks, lifecycle, invoice/payment history, refund/dispute.
Acceptance: verified payment only; signed/replay-safe/idempotent webhooks; audited reversals.
Tests: PAY suite and provider sandbox.
DoD: provider and legal/finance approval before live payment.

### Phase 5 — Profitability and Controls
Dependencies: reliable data from Phases 2–4 and approved thresholds.
Deliverables: unit economics, dashboards, plan/feature margin, budgets, alerts, reconciliation.
Acceptance: cash/revenue/tax/credits/cost/profit distinct; loss-making features detectable.
Tests: REC/PROF suites and alert tabletop.
DoD: finance reconciles dashboard to source records.

### Phase 6 — Global Commercial Readiness
Dependencies: merchant approval, entity/banking, tax/legal advisers, country roadmap.
Deliverables: market/method matrix, FX/tax/invoices, risk controls, terms and support runbooks.
Acceptance: each enabled market has approved payment/tax/consumer terms/settlement.
Tests: regional sandbox, tax/invoice, refund/FX and operational tabletop.
DoD: written legal/tax/finance approval for each market.

## 37. Open Business and Financial Decisions

| ID | Decision | Missing information / why | Recommendation / alternatives | Impact | Owner | Status |
|---|---|---|---|---|---|---|
| FIN-001 | Original conversation | Export unavailable; may contain approvals | Supply export; alternatively owner waiver | All | Product | BLOCKED |
| FIN-002 | Plan names | Confirm segments | Candidate tiers only | Positioning | Product | OPEN |
| FIN-003 | Prices | Amounts by plan/market/interval | Set after cost cohorts | Revenue | Product/Finance | OPEN |
| FIN-004 | Monthly credits | Allocation per plan | Derive from operation mix | Liability/margin | Finance | OPEN |
| FIN-005 | Credit unit/conversion | Granularity and allocation basis | Stable integer unit/version | Pricing | Finance/Architecture | OPEN |
| FIN-006 | Margin target | Numeric floor | Scenario-based target | Profit | Finance | OPEN |
| FIN-007 | Top-up packs | Sizes/prices | Worst-case mix simulation | Revenue/risk | Product/Finance | OPEN |
| FIN-008 | Free plan | Credits/render/storage | Low-cost capped access | Acquisition cost | Product | OPEN |
| FIN-009 | Trial | Length/payment/consent | No hidden auto-charge | Fraud/conversion | Product/Legal | OPEN |
| FIN-010 | Monthly expiry | Carryover and exact boundary | Explicit period policy | Liability/trust | Product/Legal | OPEN |
| FIN-011 | Top-up expiry | Expiry/no expiry | No arbitrary expiry | Liability/legal | Product/Legal | OPEN |
| FIN-012 | Refunds | Windows/failure rules | Legal-reviewed country policy | Cash/liability | Legal/Finance | OPEN |
| FIN-013 | Payment provider | Eligibility, methods, fee contract | Evaluate Razorpay/Paddle; Stripe conditional | Fees/FX | Finance/Engineering | OPEN |
| FIN-014 | Countries | Launch country list | Enable only approved markets | Tax/compliance | Legal/Product | OPEN |
| FIN-015 | Currency/settlement | USD/INR and payout currencies | Record each leg and FX | FX/margin | Finance | OPEN |
| FIN-016 | Tax/MoR | Entity/GST/export/VAT | CA/tax/legal review | Critical | Legal/Finance | OPEN |
| FIN-017 | Render limits | Duration/resolution/FPS/concurrency | Benchmark profile caps | Compute | Product/Renderer | OPEN |
| FIN-018 | Max generation cost | Per-op/user/global | Hard cap | Spend | Finance/Engineering | OPEN |
| FIN-019 | Annual discount | Rate and terms | Model churn/cash/refunds | Revenue | Finance | OPEN |
| FIN-020 | Enterprise | Commitments/support | Custom quote/contract | Revenue/risk | Sales/Legal | OPEN |
| FIN-021 | Commercial terms | Renewal/cancel/refund/usage | Counsel-approved terms | Legal | Legal | OPEN |
| FIN-022 | Revenue recognition | Credits/subscription | Accountant policy | Statements | Accountant | OPEN |
| FIN-023 | Shared cost allocation | Driver by cost pool | Document measured driver | Margin | Finance | OPEN |
| FIN-024 | FX source | Rate source/timing | Provider settlement or approved rate | Reconciliation | Finance | OPEN |
| FIN-025 | Admin adjustment | Dual-approval threshold | Role separation/audit | Fraud | Security/Finance | OPEN |

## 38. Risks and Mitigations

| Risk | Severity | Mitigation |
|---|---|---|
| Underpriced plan / unknown cost distribution | Critical | Benchmarks, p95/p99 and price floor; do not sell until known |
| Heavy-tail/unlimited usage | Critical | Hard limits, per-operation cap, concurrency and budgets |
| Duplicate webhook grant | Critical | Unique event IDs, idempotency and transactions |
| Credit race/negative balance | Critical | Atomic locking, invariant checks, freeze on mismatch |
| Provider rate increase | High | Effective-dated rate registry and margin alert |
| Missing provider usage | High | Provisional cost and reconciliation; never zero |
| Render cost variance | High | Worker telemetry and profile benchmarks |
| Refund/chargeback abuse | High | Risk rules and evidence |
| Tax misclassification | Critical | Qualified advice and market gate |
| Provider onboarding failure | High | Evaluate alternate provider; delay paid launch |
| Currency/FX errors | High | Separate currency legs and timestamps |
| Credit liability/accounting error | Critical | Accountant-approved treatment |
| Admin misuse | Critical | MFA, least privilege, dual approval and audit |
| Finance data exposure | Critical | Tenant RLS and finance RBAC |
| False profitability dashboard | High | Data lineage, reconciliation and provisional labels |

## 39. Traceability Matrix

| Source requirement | Requirement | Sections | Dependency | Verification |
|---|---|---|---|---|
| PRD BO-004 | Variable cost below realized revenue; positive contribution at plan steady state | 17–18, 30 | Cost/revenue data | PROF-002 |
| PRD BO-005 | Budgets, reservations and kill switches | 11, 31 | Credit/cost engine | PROF-001/006 |
| PRD FRM-037 | Payment only if controls implemented/tested | 6, 19–20, 35–36 | Provider/legal | PAY suite |
| PRD BILL-001 | Versioned plan interval/currency/price/credits/limits | 6–7 | Catalog | Version tests |
| PRD BILL-002 | Monthly and top-up lots separate | 8–9, 12 | Ledger | CR-003 |
| PRD BILL-003 | Monthly credits consumed first | 9 | Lot allocation | CR-003/004 |
| PRD BILL-004 | Reserve before expensive work | 10–11 | Credit engine | CR-006 |
| PRD BILL-006 | Release/refund eligible failure | 11, 24 | Failure policy | CR-012–014 |
| PRD BILL-007 | Immutable ledger | 12, 27 | DB permissions | SEC-BILL-006 |
| PRD BILL-011 | Refund/dispute/chargeback records | 20, 24, 32 | Provider adapter | PAY-009 |
| PRD BILL-013 | Unspent credits not profit | 2, 17, 29 | Accounting policy | Finance review |
| PRD BILL-014 | No paid launch before payment/legal/support tests | 19–20, 35–40 | All gates | Launch checklist |
| PRD UX-014 | Estimate credit impact before paid generation | 10–11, 28 | Cost estimate/UI | E2E preflight |
| PRD VID-038 | Cancellation settles according to incurred usage/published policy | 11, 14, 24 | Worker telemetry | Failure/cancel tests |
| PRD AI-002 | Routing checks reservation and budgets | 11, 13, 31 | AI gateway | PROF suite |
| AI spec §12–14 | Provider cost separate from customer credits | 13, 16–17 | Usage/rate registry | REC-002 |
| Video spec §18–19 | Render enqueue with reservation and outbox | 11, 14, 27 | DB/queue | Crash/idempotency |
| DB schema §K | Proposed billing entities | 27 | Approved migrations | Schema/RLS tests |
| API spec §21–23 | Billing APIs absent; target only | 28 | API implementation | Contract tests |
| Security | Signature, replay, tenant and audit controls | 20, 26, 34 | Auth/RLS/secrets | SEC-BILL suite |

Traceability remains incomplete until original conversation export and full source requirement IDs are reconciled. Proposed schema entities are not implemented.

## 40. Launch Readiness Checklist

### Commercial
- [ ] Original conversation reconciled.
- [ ] Plan prices, currencies, intervals and credits approved.
- [ ] Top-up packs/expiry approved.
- [ ] Free/trial terms approved.
- [ ] Failure/refund/dispute policy legally reviewed.
- [ ] Countries/methods/tax/MoR approved.
- [ ] Annual/enterprise terms approved if offered.
- [ ] Revenue recognition and credit liability accounting approved.

### Financial integrity
- [ ] Versioned plan/price/entitlement/provider rate catalogs.
- [ ] Source-specific credit lots and monthly-first order.
- [ ] Atomic reservation/settlement/release/refund.
- [ ] Immutable ledger and compensating entries.
- [ ] Idempotent payment, webhook and operation effects.
- [ ] AI usage and render cost reconciled.
- [ ] Storage/bandwidth measured.
- [ ] Customer charge separate from provider cost.
- [ ] Budget caps and kill switches tested.
- [ ] Dashboard distinguishes cash/revenue/tax/credits/cost/profit.

### Payment/security/operations
- [ ] Provider merchant account approved.
- [ ] Sandbox checkout/subscription/refund tests pass.
- [ ] Webhook signature/replay/dedupe verified.
- [ ] No raw payment credentials stored.
- [ ] Tenant isolation and finance RBAC pass.
- [ ] Admin refund/adjustment approvals tested.
- [ ] Secret custody/rotation tested.
- [ ] No critical vulnerabilities; high findings block by default.
- [ ] Daily/monthly reconciliation and alerting active.
- [ ] Refund/chargeback runbooks tested.
- [ ] Legal/accounting/support sign-off complete.
- [ ] No unsupported profitability claims.

**Current gate status:** no paid billing gate is certified PASS. Payment/credit subsystem is absent in inspected source.

## 41. Glossary

| Term | Meaning |
|---|---|
| Available credits | Eligible lot balance less active reservations |
| Billings | Customer amounts invoiced/charged |
| Credit | Internal non-cash usage unit |
| Credit account | Account-level balance projection/lock row |
| Credit lot | Source-specific grant |
| Credit ledger | Append-only grant/consume/release/refund/expiry journal |
| Credit reservation | Atomic hold before dispatch |
| Contribution margin | Net revenue less defined variable costs |
| Deferred revenue | Collected consideration not yet recognized under accounting policy |
| Entitlement | Server-authoritative feature/limit |
| FX | Foreign exchange |
| Gross margin | Net revenue less cost of revenue |
| Idempotency | Repeated operation has no duplicate side effect |
| Merchant of Record | Provider reselling to end customer and handling defined payment/tax obligations |
| Net revenue | Revenue after refunds/discounts/pass-through taxes per policy |
| Provider cost | Actual/estimated external service expense |
| Reconciliation | Matching internal records to provider/worker/accounting records |
| Subscription credit | Monthly grant tied to verified subscription period |
| Top-up | One-time purchased credit lot |
| Unit economics | Revenue/cost per user, operation, plan or cohort |
| Usage record | Operational telemetry; not automatically financial ledger |

## Appendix A — Canonical Internal Financial Events

Required fields: event ID, event type/schema version, occurred/recorded timestamps, account/tenant, source system, correlation ID, idempotency key, operation/payment/subscription/lot/reservation reference, currency/amount, policy/rate version, actor and redacted metadata.

Canonical families (internal names, not existing public routes): `subscription.payment_verified`, `subscription.period_started`, `subscription.period_renewed`, `subscription.status_changed`, `payment.captured`, `payment.failed`, `payment.refunded`, `payment.disputed`, `credit.lot_granted`, `credit.reserved`, `credit.settled`, `credit.released`, `credit.refunded`, `credit.expired`, `usage.provider_reported`, `cost.estimated`, `cost.actualized`, `cost.reconciled`, `budget.warning`, `budget.limit_reached`.

## Appendix B — Financial Invariants

1. Credit is not money.
2. Provider cost is not customer credit charge.
3. Redirect success is not payment proof.
4. Grant requires verified source event.
5. Monthly lot is granted once per period.
6. Top-up lot is granted once per captured purchase.
7. Monthly credits precede purchased top-ups.
8. Promo/trial order is not assumed.
9. Available balance cannot be negative.
10. Reservation precedes billable dispatch.
11. Settlement cannot exceed authorized cap.
12. Ledger is append-only.
13. Corrections are compensating entries.
14. Duplicate webhook cannot duplicate effect.
15. Provider usage comes from trusted backend/provider/worker.
16. Missing rate is not zero.
17. Customer balance is server-derived.
18. Plan/price/rate changes do not rewrite history.
19. Refund/chargeback does not erase original facts.
20. Profitability requires reconciled actual revenue, costs and OPEX.

## Appendix C — External Provider Verification Notes

- **Stripe India:** official support says service is invite-only/preview; international payments require eligible active India account and export process. Verify entity eligibility, recurring methods, local methods, FX and Billing fees.
- **Razorpay:** public pages describe domestic/international and subscription features. Verify merchant category, international recurring activation, currency/method restrictions, settlement and final fee schedule.
- **Paddle:** official pages describe supported countries and MoR/tax role; verify India supplier onboarding, product approval, credit pack model, payout and contract terms.

Vendor pages change. Recheck during onboarding and contract signature. No provider has been connected or sandbox-tested by this task.

## Final Quality Audit and Delivery Report

| Check | Result |
|---|---|
| Required 41 sections | PASS |
| Customer billing vs internal cost separated | PASS |
| Monthly credits before top-ups | PASS |
| Promotional/trial order remains policy-controlled | PASS |
| Atomic reservations/idempotent settlement | PASS — design only |
| Immutable ledger | PASS — design only |
| AI/render/storage costs measurable | PASS — design only |
| Payment provider research | PASS — public pages; eligibility unverified |
| Refunds/reconciliation/security tests | PASS — requirements defined, not executed |
| Financial formulas/scenarios | PASS — illustrative assumptions only |
| Original conversation reviewed | BLOCKED — export unavailable |
| Prices/credit allocations approved | BLOCKED |
| Payment/credit implementation | NOT IMPLEMENTED |
| Paid launch readiness | NOT CERTIFIED |

**Delivery report**
1. Path: `docs/billing/BILLING_AND_CREDITS_SPEC.md`.
2. Architecture: provider-independent adapters, billing services, verified webhook inbox/outbox, customer credit ledger and separate internal cost ledger.
3. Subscription: versioned plans/prices/entitlements and subscription state machine; grant only after verified event.
4. Credits: source-specific lots, atomic reservation, append-only ledger and compensating entries.
5. Consumption: monthly subscription credits first, purchased top-ups second; promo/trial policy open.
6. AI costs: trusted gateway usage, rate versions and estimated/actual reconciliation.
7. Render costs: per-attempt worker telemetry, profile/version, compute, disk, retries, storage and egress.
8. Provider: evaluate Razorpay (India), Paddle (global MoR), Stripe conditional on India invite; no final selection.
9. Pricing: cost + buffer + margin price floor; no plan prices/credit allocations invented.
10. Unit economics: net revenue, variable costs, contribution, operating profit, CAC/LTV/payback.
11. Controls: per-operation/user/provider/global budgets, caps, alerts and kill switches.
12. Scenarios: hypothetical `$30` payer billings, 3% refund/discount, 3.5% payment allowance, `$9` other variable cost, `$0.10` free cost; not forecasts.
13. Risks: underpricing, heavy-tail use, provider changes, render variance, ledger races, webhook fraud, tax/FX and chargebacks.
14. Open decisions: prices, credits, margins, top-ups, free/trial, expiry, refunds, provider, countries, currencies, tax, render caps, cost caps and terms.
15. External approvals: merchant onboarding, provider rate cards, cloud invoices, accountant/CA, legal/tax/privacy, finance and security.
16. Conflicts: original conversation unavailable; `usage_records` is not ledger; payment APIs absent; DB entities proposed only; voice/image integrations incomplete.
17. Validation: read-only source inspection, official payment-provider page review, section/structure checks. No application or sandbox tests.
18. Blockers: missing conversation export, commercial approvals, provider eligibility, DB/ledger implementation, payment/webhook integration, cost ingestion, legal/accounting review and independent security verification.

**This specification does not prove FRAMORA is profitable. Paid billing must remain disabled until policy, real unit-cost evidence, ledger, payment verification, security, reconciliation and legal/accounting gates pass.**


## Appendix D — Required Architecture and Workflow Diagrams

### D1. Overall billing architecture

```mermaid
flowchart LR
    UI[Customer UI] --> API[Authenticated API]
    API --> ENT[Entitlement Service]
    API --> BILL[Billing Domain]
    BILL --> LEDGER[Credit Ledger]
    BILL --> PAY[Payment Adapter]
    PAY --> WH[Verified Webhook Inbox]
    WH --> BILL
    BILL --> DB[(Financial Database)]
    BILL --> OUT[Transactional Outbox]
    OUT --> JOB[AI / Render Operation]
    JOB --> USAGE[Trusted Usage Ingestion]
    USAGE --> COST[Internal Cost Ledger]
    COST --> RATE[Provider Rate Registry]
    DB --> RECON[Reconciliation]
    COST --> RECON
    PAY --> RECON
    RECON --> FIN[Finance Dashboard]
    LEDGER --> FIN
```

### D2. Subscription lifecycle

```mermaid
stateDiagram-v2
    [*] --> incomplete
    incomplete --> active: payment verified
    incomplete --> trialing: approved trial
    incomplete --> past_due: payment failed
    trialing --> active: conversion verified
    trialing --> expired: trial ends
    active --> active: renewal paid
    active --> past_due: renewal failed
    past_due --> active: payment recovered
    active --> cancelled: cancel requested
    cancelled --> expired: paid period ends
    active --> paused: approved pause
    paused --> active: resume verified
```

### D3. Credit allocation lifecycle

```mermaid
flowchart TD
    A[Verified source event] --> B{Source type}
    B -->|Subscription period| C[Create monthly lot]
    B -->|Captured top-up| D[Create purchased lot]
    B -->|Approved campaign| E[Create promotional lot]
    B -->|Approved trial| F[Create trial lot]
    C --> G[Append allocation ledger entry]
    D --> G
    E --> G
    F --> G
    G --> H[Update balance projection]
    H --> I[Reconcile ledger and lot]
    I --> J[Expose sanitized balance to owner]
```

### D4. Credit reservation and settlement

```mermaid
flowchart TD
    A[Authenticated operation request] --> B[Validate entitlement and limits]
    B --> C[Estimate cost and customer charge]
    C --> D[Check user/provider/global budgets]
    D --> E[Lock account and eligible lots]
    E --> F{Enough available credits?}
    F -->|No| X[Reject before dispatch]
    F -->|Yes| G[Create reservation + lot allocations + outbox]
    G --> H[Commit transaction]
    H --> I[Dispatch operation]
    I --> J[Collect trusted actual usage]
    J --> K[Calculate final charge within authorized cap]
    K --> L[Settle consumed credits]
    L --> M[Release unused reserved credits]
    M --> N[Append ledger events and reconcile]
```

### D5. Monthly credits versus purchased top-up consumption

```mermaid
flowchart TD
    A[Operation needs credits] --> B[Load eligible monthly lots]
    B --> C{Monthly credits available?}
    C -->|Yes| D[Reserve monthly lot amount]
    C -->|No| E[Load eligible purchased top-up lots]
    D --> F{Reservation fully covered?}
    E --> G[Reserve top-up lots in approved order]
    G --> F
    F -->|Yes| H[Commit reservation]
    F -->|No| I[Release partial holds and reject]
    H --> J[Execute operation]
```

### D6. Payment checkout and webhook flow

```mermaid
sequenceDiagram
    participant U as User
    participant A as FRAMORA API
    participant P as Payment Provider
    participant W as Webhook Inbox
    participant B as Billing Service
    U->>A: Request checkout
    A->>A: Validate plan, price, market, idempotency
    A->>P: Create hosted checkout
    P-->>A: Checkout reference
    A-->>U: Checkout URL
    U->>P: Complete payment
    P-->>U: Redirect (not proof)
    P->>W: Signed payment event
    W->>W: Verify signature and deduplicate
    W->>B: Process canonical event
    B->>P: Fetch canonical state if ambiguous
    P-->>B: Verified payment/subscription state
    B->>B: Activate period and grant once
```

### D7. Refund and reversal flow

```mermaid
flowchart TD
    A[Refund/dispute request or provider event] --> B[Load original payment and operation]
    B --> C[Verify authority and policy]
    C --> D{Approved / provider confirmed?}
    D -->|No| E[Reject or hold for review]
    D -->|Yes| F[Issue provider refund or record dispute]
    F --> G[Persist immutable refund reference]
    G --> H[Post compensating payment/credit entries]
    H --> I[Preserve original provider and render costs]
    I --> J[Reconcile payment, credits and accounting]
```

### D8. AI usage to customer billing flow

```mermaid
flowchart LR
    A[Customer task] --> B[Entitlement and credit preflight]
    B --> C[Reserve credits]
    C --> D[AI Gateway]
    D --> E[Approved Provider]
    E --> F[Provider usage response]
    F --> G[Normalize tokens / audio / image units]
    G --> H[Apply effective provider rate]
    H --> I[Internal AI cost record]
    I --> J[Customer charge policy]
    J --> K[Settle credit ledger]
    I --> L[Cost reconciliation and margin]
```

### D9. Video render cost accounting flow

```mermaid
flowchart TD
    A[Approved plan revision] --> B[Estimate profile cost]
    B --> C[Budget check and credit reservation]
    C --> D[Create durable render job]
    D --> E[Isolated cloud worker]
    E --> F[Capture CPU / memory / time / disk]
    F --> G[Capture retries / output bytes / profile]
    G --> H[Validate output and QA]
    H --> I[Compute direct render cost]
    I --> J[Storage and egress attribution]
    J --> K[Settle customer credits]
    K --> L[Plan / feature / customer margin reporting]
```

### D10. Financial reconciliation workflow

```mermaid
flowchart TD
    A[Provider reports and internal events] --> B[Normalize IDs, currency and timestamps]
    B --> C[Match payment, subscription, usage, render and ledger records]
    C --> D{All records match?}
    D -->|Yes| E[Mark reconciled]
    D -->|No| F[Create discrepancy record]
    F --> G[Classify severity and assign owner]
    G --> H[Investigate source evidence]
    H --> I{Correction required?}
    I -->|Yes| J[Post compensating entry / provider correction]
    I -->|No| K[Document approved exception]
    J --> L[Re-run reconciliation]
    K --> L
    L --> M[Close with reviewer and audit evidence]
```
