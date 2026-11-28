# FRAMORA — Billing and Commercial Policy

> **Document status: INTERNAL POLICY DESIGN / NOT APPROVED FOR CUSTOMER PUBLICATION.** The original planning conversation is unavailable. This policy is reconciled to accessible PRD and `BILLING_AND_CREDITS_SPEC.md`; exact prices, credit amounts, taxes, expiry, refund terms, payment provider and regional availability remain open. No billing/payment/credit implementation was found in the inspected repository.

## 1. Document Control

| Field | Value |
|---|---|
| Canonical path | `docs/operations/BILLING_AND_COMMERCIAL_POLICY.md` |
| Product | FRAMORA — Where Ideas Become Motion |
| Legacy identifiers | VISTOON; internal identifiers preserved |
| Prepared | 2026-11-24 |
| Policy owner | Product + Finance (assignment required) |
| Technical authority | `docs/billing/BILLING_AND_CREDITS_SPEC.md` |
| Classification | Internal draft; not contractual customer terms |
| Status | NOT APPROVED; paid launch BLOCKED |
| Markets | India and international target; provider/legal eligibility open |

## 2. Executive Summary

FRAMORA's approved product direction in available PRD material is subscription plans with monthly generation credits and optional purchased top-ups. The technical billing specification states monthly subscription credits are consumed before purchased top-ups; reservations precede expensive work; actual usage is settled; credits are not cash or recognized profit. Exact prices, credit allocations, plan names, currency, tax, expiration, refund, payment provider and customer-facing policy are not approved.

Current code contains `usage_records` telemetry and beta plan display only. No subscription, payment checkout/webhook, credit wallet/lots, reservation/settlement/refund, immutable credit ledger or payment reconciliation exists in the inspected snapshot. Therefore this document defines intended policy and launch controls; it does not describe an operational billing service and must not be published as terms.

## 3. Purpose and Scope

Defines internal commercial rules, customer-facing policy topics, credit lifecycle, payment integrity, usage transparency, unit economics and risk controls. The technical schema/API/transaction design remains in `docs/billing/BILLING_AND_CREDITS_SPEC.md`. This document is not a contract, tax opinion, refund commitment or price list.

## 4. Commercial Principles

- Revenue is not profit; customer credits are not money or cash.
- Every generation must have traceable usage, bounded cost, reservation, settlement and outcome.
- No frontend balance may authorize generation.
- No unlimited AI/render usage without measured unit economics and approved limits.
- Monthly subscription credits and purchased top-ups remain distinct lots.
- The approved consumption order is monthly credits first, purchased top-ups second.
- Failed jobs retain internal cost evidence; customer credit treatment follows an approved published policy.
- Payments and webhook events are verified, idempotent, ordered/reconciled and auditable.
- Never silently change an existing customer's plan, credit terms or price.
- Free usage has explicit resource caps and abuse controls.
- Do not claim a plan is profitable without reconciled provider and infrastructure cost data.

## 5. Customer Segments

Candidate segments (not all approved for MVP): individual creators evaluating the product; active creators producing recurring videos; professional creators needing predictable capacity; small businesses/brands; agencies and enterprise customers requiring seats, controls, support or contracted terms. Teams/marketplace/API features may be deferred. Segment definitions must be validated through customer research and actual usage rather than assumed willingness to pay.

## 6. Subscription Model

**Approved direction:** recurring subscription plans. Plan catalog and payment cadence details are not finalized. Candidate tiers shown in the technical spec—Free, Starter, Creator, Pro, Business and Enterprise—are proposals, not an approved price list. Annual billing, discounts, trials, grace periods and plan-specific entitlements remain OPEN.

Each published plan version must define: code/version; customer segment; billing interval; price/currency/market; tax display; included monthly credits; allowed tasks/models; max duration/upload size; concurrency; storage; retention; support; feature access; effective dates; cancellation/renewal terms; overage behavior; worst-case permitted cost; margin evidence; and approval owner. Plan changes are versioned; historical subscriptions retain their accepted terms subject to law/contract.

## 7. Plan Entitlements

Entitlements must be server-side, versioned and checked at admission and execution. Frontend display is informational only. Enforce generation count/credits, max video duration, max media size, concurrency, storage, premium provider access, export and retention. No values are approved in this document. Do not advertise unlimited rendering or AI. If a user reaches a limit, explain the limit and reset/upgrade options without silently charging extra. Do not interrupt a paid job mid-flight without documented safety/abuse basis.

## 8. Monthly Credit Allocation

Monthly credits are a non-cash usage entitlement granted only after authoritative subscription activation/renewal confirmation. Each grant must be tied to subscription ID, plan version and billing period with a unique idempotency key. The lot stores grant quantity, available/reserved/consumed amounts, issue/expiry timestamps, source and policy version. Allocation values and carryover/expiry policy are OPEN. Never grant from an unverified checkout redirect or duplicate webhook.

## 9. Credit Top-Ups

Purchased top-ups are optional one-time packs and remain logically separate from monthly credits. A top-up must reference a server-defined pack/version, currency/market, price, credit quantity, payment capture reference, idempotency key and policy version. Do not allow customer-supplied credit quantities or prices. Top-up availability, pack sizes, minimums, expiry, refund and promotional stacking are OPEN. Never silently renew a top-up. Grant only after verified authoritative payment confirmation and successful idempotent processing.

## 10. Credit Consumption Rules

Use the specified order from `BILLING_AND_CREDITS_SPEC.md`:

1. Eligible monthly subscription credit lots first (period-bound; deterministic lot order must be fixed in implementation).
2. Eligible purchased top-up lots second (earliest-expiring-first only if expiry is approved; otherwise deterministic FIFO).

Promotional/trial credits and their ordering are unresolved. A generation may draw from multiple lots; every allocation must be recorded. No balance may be double-counted. Expired/locked/reversed lots are not spendable. Never cash out or transfer credits unless an explicit approved policy and law allow it.

## 11. Credit Reservation and Settlement

Before dispatching any expensive generation, the backend must calculate a bounded estimate and atomically reserve eligible credits. Reservation binds user, project, generation/job, plan revision, cost-estimate version, lots and idempotency key. If reservation fails, do not dispatch paid work. After completion, settle actual charge against reserved lots and release unused reservation to its original lots. If actual usage exceeds reservation, do not silently create negative balance; use a documented cap/approval path. A failed/partial generation follows the approved refund/partial-settlement policy; that policy is not yet approved. Retries must not create duplicate reservations or charge twice.

## 12. Failed Generation and Refund Policy

Customer credit refund rules are OPEN and require legal/product approval. The system must distinguish: failure before provider/worker execution; provider call billed but no usable output; partial render; QA failure; customer cancellation; user-supplied invalid media; provider outage; abuse/policy rejection. Record actual cost even when customer credits are refunded. Customer refund amount must follow a versioned policy, not ad-hoc operator discretion. Use compensating ledger entries, never edit historical entries. Display the reason and adjustment in customer history. Do not promise cash refund or credit refund terms until approved.

## 13. Credit Expiration

Monthly credit period boundary, carryover and top-up expiry are OPEN. Technical specification warns not to silently expire, transfer or cash out credits. Before approval define exact timezone, period start/end, renewal delay, grace period, treatment on cancellation/downgrade, top-up expiry, promotional credits and customer notifications. Legal review must determine prepaid credit, stored value, consumer and tax implications in each market. Never implement expiration by deleting ledger history.

## 14. Subscription Renewal

Renewal must be driven by provider-authoritative subscription/invoice/payment events. Grant a monthly lot exactly once per verified paid/authorized period according to approved collection policy. Handle delayed/out-of-order webhooks through event inbox, provider fetch/reconciliation and idempotency. Renewal failure, grace, retry schedule, entitlement suspension and customer notification are OPEN. Keep access/credit state and payment state separate; do not infer payment success from browser redirect.

## 15. Subscription Cancellation

Cancellation timing (immediate vs end-of-period), access through paid term, unused monthly credit treatment, top-up availability, refund eligibility and data retention are OPEN. Customer flow must show effective date and consequence before confirmation, then store provider event and policy version. Cancellation must stop future renewals but not rewrite past invoices or ledger entries. Preserve project export/deletion rights subject to policy and law.

## 16. Plan Upgrades and Downgrades

Proration, immediate entitlement change, credit allocation, renewal anchor, downgrade scheduling and existing jobs are OPEN. Define explicit effective time and calculation using provider-authoritative amounts. Do not grant duplicate monthly credits during plan changes. Downgrades must not delete customer content without notice and approved retention policy. Preserve accepted historical price/plan versions and audit every admin override.

## 17. Payment Processing

No payment gateway is currently integrated. Candidate evaluation in the technical spec: Razorpay for India domestic, Paddle as global Merchant of Record candidate, Stripe conditional on India invite/eligibility. No provider is selected. Evaluate legal entity eligibility, product acceptance, supported countries/currencies/methods, recurring billing, top-up/prepaid-credit acceptability, settlement, FX, refunds, chargebacks, taxes, fees, payout schedule, sandbox, webhook security, contract and support. Choose one primary provider for MVP unless evidence justifies dual provider complexity.

Checkout must be hosted/tokenized where possible. FRAMORA must not store card PAN/CVV. Store provider references and transaction metadata only. Payment state changes only from verified server-to-server event or authoritative provider API confirmation.

## 18. Payment Failures

Classify declined, insufficient funds, authentication required, provider timeout, duplicate request, webhook delay, subscription past due and provider outage. Do not grant paid credits before confirmation. Retry only according to provider and approved policy; avoid duplicate charges. Notify customer with safe actionable information. Grace period, retries, dunning and entitlement suspension are OPEN. Never expose raw provider error payloads containing sensitive details.

## 19. Refunds and Disputes

Refund eligibility, time window, partial refunds, top-up refunds, subscription refunds, chargeback fees and fraud handling require legal/finance approval. Every refund links to original payment, invoice, subscription, credit lot and ledger entries. If credits have already been consumed, define recovery/debt/chargeback treatment before launch; do not invent negative balance behavior. Reconcile provider refund events and internal compensating ledger records. Disputes must have owner, evidence, response deadline and customer communication trail.

## 20. Taxes and Invoicing

FRAMORA targets India and international markets, but operating entity, tax registrations, place-of-supply, VAT/GST/sales-tax obligations, invoice format, withholding, currency conversion and accounting treatment are unresolved. Obtain qualified tax advice per jurisdiction. Determine whether selected payment provider acts as Merchant of Record or merely payment processor; responsibilities differ. Store invoice/receipt reference, tax jurisdiction, tax rate/basis, currency, amount, FX rate/source where required and provider transaction ID. Never claim tax included/excluded until price display and checkout are configured consistently.

## 21. Usage Transparency

Customer account should show active plan, plan renewal/effective date, monthly credit allocation and remaining balance, purchased top-up balance, usage by generation, reserved/settled/released credits, failed-generation adjustment, subscription/payment status, invoice history and applicable taxes. Distinguish estimates from final charges. Provide pre-generation credit estimate when technically reliable; disclose variable/uncertain cost. No hidden deductions. Current UI/API usage is not proof of a customer wallet or invoice-grade usage history.

## 22. Fair Usage Policy

A future customer-facing Fair Usage Policy must define permitted use, rate/concurrency/duration/storage limits, prohibited automation/abuse, enforcement steps, notice, appeals and effect on active jobs. Limits must be transparent, consistent, plan-specific and non-discriminatory. Do not use vague “unlimited” claims. If limits are reached, explain the metric, current usage and reset date/upgrade options. Emergency protective suspension must be proportionate, logged, reviewed and communicated where safe/lawful.

## 23. Abuse Prevention

Monitor automated account creation, repeated promotions, payment fraud, stolen payment methods, account sharing, concurrent job abuse, repeated failed jobs, high-cost model selection, oversized uploads, storage hoarding, API scraping and chargeback patterns. Use risk signals proportionately; avoid discriminatory profiling. Require human review for disputed suspensions and false positives. Promotion eligibility, device/IP heuristics, identity verification and account limits require privacy/legal review. Do not expose detection rules in a way that enables bypass.

## 24. AI and Rendering Cost Controls

Admission control must evaluate plan entitlement, available credits, per-user/project concurrency, video duration, media size, selected provider/model, maximum token/output limits, estimated render profile, retry budget and global provider/worker budget. Record each provider call and worker attempt with actual usage/cost where available. Keep retries bounded; never retry non-idempotent paid operations blindly. Kill switches must pause new work safely without corrupting active jobs or balances. High-cost fallback requires explicit capability policy and cost ceiling. Customer communication is required for material feature/quality change.

## 25. Unit Economics

Definitions:

- **Revenue per paying customer (ARPPU):** recognized subscription/top-up revenue allocated to paying customers for the period / average paying customers. State accounting basis and exclude taxes collected on behalf of authorities.
- **ARPU:** recognized revenue / average active users for the period; do not confuse with ARPPU.
- **Cost per generation attempt:** attributable AI + voice/transcription/image + worker compute + storage/egress + retry + directly attributable service costs for one attempt.
- **Cost per successful video:** attributable costs of all attempts (including failed/retried attempts allocated to successful outputs or cohort) / QA-passing delivered videos; publish denominator methodology.
- **Gross profit:** net revenue minus cost of revenue under approved accounting policy.
- **Gross margin:** gross profit / net revenue.
- **Contribution margin:** net revenue less variable payment fees, refunds/chargebacks, provider costs, render/storage/bandwidth and other variable support/serving costs, divided by net revenue.
- **CAC:** acquisition spend / new paying customers attributed under documented window/model.
- **LTV:** contribution-based expected customer lifetime value; do not estimate until retention/cohort data is sufficient.

Customer credits are not revenue/profit when granted; unspent balances are not earned profit. Revenue recognition for prepaid/top-up credits requires accountant/legal determination. Do not assume subscription billings equal recognized revenue.

## 26. Gross Margin Monitoring

Every plan/version must be modeled at low, typical, high, maximum-permitted, abuse, expensive-model, long-duration and high-retry usage. Required inputs: price net of tax, billing currency/FX, discounts, refunds, provider fees, included credits, actual credit-to-operation conversion, AI rate card by model and effective date, voice/image/transcription rates, render CPU/RAM/time cost, storage retention/GB-month, bandwidth/egress, payment fee/fixed fee, chargebacks, support/ops allocation and free-user cost. None of the plan-specific inputs are approved here.

Formula template:

`Net revenue = gross customer consideration - discounts - refunds - taxes collected for authorities - chargebacks (per accounting policy)`

`Variable cost = AI + voice/audio + image/transcription + render compute + storage/egress + payment fees + retries + other directly attributable variable costs`

`Contribution profit = net revenue - variable cost`

`Contribution margin % = contribution profit / net revenue × 100`

If net revenue is zero, report margin as N/A, not zero or infinity. Worst-case permitted exposure must fit approved plan price or be constrained by limits. No positive margin is assumed.

## 27. Revenue and Cost Reporting

| Metric | Calculation/source | Frequency | Owner | Current status |
|---|---|---|---|---|
| Cost per successful video | Attributable attempt costs / QA-passing outputs; provider + worker + storage events | Daily/weekly | Finance + Video | Not fully instrumented |
| Revenue per payer | Recognized net revenue / average payers | Monthly | Finance | Payment/revenue system absent |
| Plan contribution margin | Net revenue less variable costs / net revenue by plan version | Monthly/cohort | Finance | Inputs absent |
| High-cost users | Cost/user and cost/entitlement cohort | Daily | Finance/Trust | Cost attribution partial |
| Failed render cost | Worker/provider costs for failed attempts | Daily | Video/Finance | Requires instrumentation |
| Model quality-to-cost | Evaluation score vs actual unit cost by task/model | Release + monthly | AI lead | Evaluation/cost data incomplete |
| Idle capacity | Paid worker idle time / provisioned worker time | Daily | Infrastructure | Worker fleet absent |
| Free-user cost | Variable cost for free cohort / free active users | Weekly | Finance/Product | Not measured fully |
| Refund/chargeback loss | Refunds + fees + chargebacks / gross billings | Monthly | Finance | Payment integration absent |
| Spend vs budget | Actual committed spend / approved budget | Daily/monthly | Finance/CTO | Budget not approved |

## 28. Customer Support and Billing Disputes

Support must verify account ownership before discussing payment, credits or invoice data. Capture payment reference, invoice ID, generation ID, timestamp, currency and policy version; do not request full card number/CVV/password/OTP. Disputes follow published terms and provider deadlines. Escalate duplicate charge, missing credit, unexpected deduction, refund and chargeback to finance/billing owner. Preserve evidence; make adjustments only through audited compensating ledger entries. Support access to project content requires documented need and customer authorization where appropriate.

## 29. Commercial Risk Controls

| Risk | Control | Release gate |
|---|---|---|
| Duplicate payment/webhook | Signature verification, inbox uniqueness, idempotency, reconciliation | P0 |
| Duplicate credit grant/spend | Unique business keys, atomic ledger transactions, concurrency tests | P0 |
| Unapproved/over-budget generation | Server entitlement + reservation + cost ceiling | P0 |
| Negative-margin plan | Scenario model with measured costs and approved limits | P1; no paid launch without decision |
| Free-tier abuse | Per-account/plan/global budget caps and fraud controls | P1 |
| Provider fallback cost spike | Approved fallback matrix and cost guard | P1 |
| Refund/chargeback mismatch | Provider/internal reconciliation | P0 |
| Hidden/ambiguous deduction | Customer ledger and preflight estimate | P1 |
| Cost attribution gaps | Correlated usage and pricing versions | P1 |

## 30. Open Pricing and Policy Decisions

| ID | Decision | Current status | Decision owner |
|---|---|---|---|
| COM-01 | Plan names and target segments | Candidate tiers only | Product |
| COM-02 | Monthly/annual prices and currencies | OPEN; no approved values | Product/Finance |
| COM-03 | Monthly credit allocations | OPEN | Product/Finance |
| COM-04 | Credit unit conversion by feature/profile | OPEN; requires cost model | Finance/Engineering |
| COM-05 | Monthly credit carryover/expiry | OPEN | Product/Legal |
| COM-06 | Top-up packs, pricing, expiry/refund | OPEN | Product/Finance/Legal |
| COM-07 | Trial/free credits and eligibility | OPEN | Product/Finance |
| COM-08 | Consumption order for promo/trial lots | OPEN; monthly then purchased top-up confirmed | Product |
| COM-09 | Failed/partial render credit refund | OPEN | Product/Legal/Finance |
| COM-10 | Renewal grace/dunning/cancellation | OPEN | Product/Finance |
| COM-11 | Upgrade/downgrade proration | OPEN | Product/Finance |
| COM-12 | Payment provider and supported markets | No provider selected | Finance/Legal/Engineering |
| COM-13 | Tax/invoice/revenue recognition | Counsel/accountant review required | Finance/Legal |
| COM-14 | Usage/concurrency/upload/duration caps | OPEN; measured limits needed | Product/Video |
| COM-15 | Margin floor and global spend caps | OPEN; data required | Finance/CTO |
| COM-16 | Refund/dispute/chargeback policy | OPEN | Legal/Finance |
| COM-17 | Customer support SLA | OPEN | Product/Support |

## 31. Implementation and Audit Requirements

Before paid billing launch:

- Implement server-authoritative versioned plans/entitlements.
- Implement payment adapter and hosted checkout with approved provider.
- Verify webhook signatures and replay/idempotency; persist event inbox and processing state.
- Implement subscription lifecycle and reconciliation.
- Implement separate monthly and purchased credit lots.
- Implement atomic reservation, settlement, release, refunds and append-only ledger.
- Record provider/model/rate-card version and actual usage/cost for each call.
- Attribute render CPU/time/storage/egress/retry costs per generation.
- Implement spending caps, plan quotas, concurrency and kill switches.
- Provide customer usage/credit/payment history and support audit trail.
- Test all invariants in `docs/testing/TEST_PLAN.md`.
- Reconcile internal payments/subscriptions/refunds/credits with provider statements.
- Obtain legal/tax/accounting approval for customer-facing terms.

### Required financial invariants

1. No generation without an authorized atomic credit reservation.
2. One generation cannot create duplicate reservations.
3. Success settles the correct reserved amount and releases unused amount.
4. Failure follows a published, versioned refund policy while retaining actual cost evidence.
5. Monthly and purchased lots remain distinguishable.
6. Concurrent spend cannot overspend a lot or create negative balances.
7. Every adjustment is an auditable append-only event.
8. Webhook retries cannot duplicate payment, subscription or credit grants.
9. Frontend balances are never authoritative.
10. Credits are granted only under verified commercial rules and authoritative payment/subscription events.
11. Actual provider/worker cost is not inferred from customer credit deduction.
12. Reconciliation discrepancies pause affected financial actions pending review.

### Customer-facing publication checklist

- [ ] Plan names, prices, currencies and intervals approved.
- [ ] Tax display and invoice responsibilities approved.
- [ ] Credit grant/consumption/expiry/carryover wording approved.
- [ ] Top-up and refund terms approved.
- [ ] Renewal/cancellation/upgrade/downgrade terms approved.
- [ ] Fair usage, upload/duration/concurrency/storage limits published.
- [ ] AI/provider disclosures and privacy notice consistent.
- [ ] Payment provider and country/method availability verified.
- [ ] Customer history and dispute support operational.
- [ ] Legal, tax and accounting review complete.

### Cross-document references

- Technical ledger/cost architecture: `docs/billing/BILLING_AND_CREDITS_SPEC.md`.
- Verification/release gates: `docs/testing/TEST_PLAN.md`.
- AI rate cards and provider usage: `docs/ai/AI_PROVIDER_SPEC.md`.
- Rendering cost/worker lifecycle: `docs/video/VIDEO_PIPELINE_AND_RENDERER_SPEC.md`.
- Operational budgets/alerts/reconciliation: `docs/operations/DEPLOYMENT_AND_OPERATIONS_RUNBOOK.md`.
- Customer content/privacy/processor controls: `docs/operations/PRIVACY_AND_DATA_GOVERNANCE.md`.
- Security: `docs/SECURITY.md`.

**Publication restriction:** Until COM-01–COM-17 are resolved as applicable and provider/legal/accounting approvals are obtained, this file is an internal decision framework, not customer terms. No specific plan price, credit quantity, expiry, tax, refund or margin is approved by this document.
