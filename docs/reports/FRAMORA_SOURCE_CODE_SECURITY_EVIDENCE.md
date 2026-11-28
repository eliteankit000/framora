# FRAMORA — SOURCE-CODE SECURITY AUDIT EVIDENCE

**Audit Date:** 2026-11-27  
**Working Directory:** `C:\Users\admin\Downloads\FRAMORA\FRAMORA\FRAMORA\FRAMORA\framora`

## 1. Commands Executed During Audit (Read-Only / Isolated)
1. `npm run typecheck` -> Exit `0`
2. `npm run build` -> `✓ built in 2.26s`, Exit `0`
3. `npm audit` -> `found 0 vulnerabilities`, Exit `0`
4. `npx tsx tests/mvp-launch-blockers.test.ts` -> `pass 5, fail 0`, Exit `0`
5. `npx tsx tests/step4b-container-sandbox.test.ts` -> `56 passed, 0 failed, 9 skipped`, Exit `0`
6. `graphify query "production-plans credits rate-limiter malware-scanner" --budget 1000` -> `157 nodes found, 19 shown` (Exit `0`)

## 2. Toolkit Availability
- **Graphify (`0.9.121`):** Available; queried `graphify-out/graph.json`.
- **Ponytail (`.agents/rules/ponytail.md`):** Available; applied to coupling/minimal-diff audit.
- **BMAD Method (`_bmad/`):** Available; used for P0–P3 risk classification.
- **OpenSpec:** Unavailable on `admin` user PATH.
- **Claude-Mem:** Unavailable (`agy` CLI absent).
