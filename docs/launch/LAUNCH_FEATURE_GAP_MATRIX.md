# FRAMORA — Launch Feature Gap Matrix (Phase 0)

**Date:** 2026-11-27  
**Authoritative Mapping:** Maps product journeys to [BACKEND_GAP_MATRIX.md](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/docs/audit/BACKEND_GAP_MATRIX.md).

| Feature / Journey | Backend Status | Frontend Status | Infra Dependency | Launch Gate Status |
|---|---|---|---|---|
| **Auth, Sessions, MFA & Break-Glass** (`REQ-BE-01/03/04`) | **VERIFIED** | **IMPLEMENTED** (`/signin`, `/signup`, `/settings`) | Prod `/run/secrets/mfa_keys.json` | **PARTIAL (Key mount pending)** |
| **Email Verification & Reset** (`REQ-BE-02`) | **IMPLEMENTED** (`auth_tokens`, `requireVerifiedEmail`) | **IMPLEMENTED** | `EMAIL_PROVIDER` (SPF/DKIM/DMARC) | **BLOCKED** (No `EMAIL_PROVIDER`) |
| **Projects, Conversations, Scripts, DNA, Refs** (`REQ-BE-12/16`) | **VERIFIED** (with `016` RLS) | **IMPLEMENTED** (`/app/studios/*`) | Managed PostgreSQL 16/17 | **VERIFIED (Local/Test PG)** |
| **Private Storage & Chunked Upload + AV** (`REQ-BE-23/24/26`) | **VERIFIED** (EICAR + `scan_status` + `asset_scan_results`) | **IMPLEMENTED** | Live R2/S3 + ClamAV daemon | **BLOCKED** (No live R2/ClamAV) |
| **Plan Revisions & Approval Gate** (`REQ-BE-11/29`) | **VERIFIED** (`012` + `015` triggers) | **IMPLEMENTED** (`VideoStudio.tsx`) | Managed PostgreSQL | **VERIFIED** |
| **Cloud Video Rendering Worker** (`REQ-BE-21/22/27/28`) | **BLOCKED** (`CLOUD_RENDER_WORKER_CONFIGURED=false`) | **IMPLEMENTED** (`RenderQueue.tsx`) | Linux Docker host + Redis + `studio-kit.zip` | **BLOCKED** |
| **Credit Ledger & Payments** (`REQ-BE-31/32/33`) | **VERIFIED** (Ledger/Recovery) / **BLOCKED** (Payments) | **IMPLEMENTED** (Usage view) | `COM-01..17` + Stripe/Razorpay | **BLOCKED** |
| **Distributed Rate Limiting** (`REQ-BE-38`) | **IMPLEMENTED** (Lua `EVAL` + fail-closed prod) | N/A | Live Redis (`REDIS_URL`) | **BLOCKED** (No live Redis) |
