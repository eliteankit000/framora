# FRAMORA — Configuration B Deployment Preparation

**Date:** 2026-11-27  
**Status:** Prepared (NOT activated, NOT deployed)

- **Artifacts:** [docker-compose.prod.yml](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/docker-compose.prod.yml), [docker/Dockerfile.app](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/docker/Dockerfile.app), [server/lib/env-schema.ts](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/server/lib/env-schema.ts).
- **Pre-Deploy Checklist:**
  1. Provision Supabase Pro + run migrations `001`–`017` via `DATABASE_URL_MIGRATION`.
  2. Provision Hetzner CX32 + Cloudflare R2 + AWS SES + DNS (`A`/`AAAA` -> CX32).
  3. Supply secrets via host `.env` (never committed): `DATABASE_URL_API`, `DATABASE_URL_WORKER`, `REDIS_PASSWORD`, `VISTOON_SIGNING_SECRET`, `RUNNER_PUBLIC_KEY` (API only), `S3_*`, `EMAIL_PROVIDER`, `RAZORPAY_*` (sandbox only until `COM-01..17` approved).
  4. Validate config with `validateProductionConfig('api')` & `validateProductionConfig('worker')` before `docker compose -f docker-compose.prod.yml up -d`.
