# FRAMORA — Commercial Decision Register (`COM-01` through `COM-17`)

**Date:** 2026-11-27  
**Source:** [BILLING_AND_COMMERCIAL_POLICY.md](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/docs/operations/BILLING_AND_COMMERCIAL_POLICY.md)  
**Rule:** No prices or commercial terms are invented; all 17 decisions require explicit owner approval before enabling `BILLING_COMMERCIAL_CONFIGURED = true`.

| ID | Decision | Status | Owner | Blocking Impact |
|---|---|---|---|---|
| **COM-01** | Plan names & target segments | **OPEN** | Product | Blocks subscription UI & entitlement tiers |
| **COM-02** | Monthly/annual prices & currencies (INR / USD) | **OPEN** | Product / Finance | Blocks checkout & `getRequiredRenderCredits` |
| **COM-03** | Monthly credit allocations | **OPEN** | Product / Finance | Blocks plan provisioning |
| **COM-04** | Credit unit conversion by feature/resolution | **OPEN** | Finance / Eng | Blocks production `RenderCostProvider` |
| **COM-05** | Monthly credit carryover / expiry | **OPEN** | Product / Legal | Blocks `credit_lots.expires_at` policy |
| **COM-06** | Top-up packs, pricing, expiry/refund | **OPEN** | Product / Finance / Legal | Blocks top-up checkout |
| **COM-07** | Trial / free credits & eligibility | **OPEN** | Product / Finance | Blocks signup grant policy |
| **COM-08** | Promo/trial lot consumption order | **PARTIAL** | Product | Monthly-then-topup implemented in `credits.ts` |
| **COM-09** | Failed/partial render credit refund | **OPEN** | Product / Legal / Finance | Release on failure implemented; post-settle refund TBD |
| **COM-10** | Renewal grace / dunning / cancellation | **OPEN** | Product / Finance | Blocks subscription lifecycle |
| **COM-11** | Upgrade / downgrade proration | **OPEN** | Product / Finance | Blocks plan changes |
| **COM-12** | Payment provider & supported markets | **OPEN** | Finance / Legal / Eng | Razorpay recommended for India; vendor approval needed |
| **COM-13** | Tax / GST invoicing / revenue recognition | **OPEN** | Finance / Legal | 18% GST invoicing required in India |
| **COM-14** | Usage / concurrency / upload / duration caps | **OPEN** | Product / Video | Needed to prevent CX32 worker saturation |
| **COM-15** | Margin floor & global spend caps | **OPEN** | Finance / CTO | Protects against AI/render cost overruns |
| **COM-16** | Refund / dispute / chargeback policy | **OPEN** | Legal / Finance | Required for payment onboarding |
| **COM-17** | Customer support SLA | **OPEN** | Product / Support | Required for ToS |
