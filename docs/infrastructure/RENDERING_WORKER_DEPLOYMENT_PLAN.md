# FRAMORA — Rendering Worker Deployment Plan & `studio-kit.zip` Investigation

**Date:** 2026-11-27

## 1. `studio-kit.zip` (`REQ-BE-28`) Investigation
- **Repo Evidence:** `docs/ARCHITECTURE/SYSTEM_DESIGN.md:178` & `docs/audit/BACKEND_GAP_MATRIX.md:35` specify a pre-built `studio-kit.zip` artifact to be inspected, checksummed, licensed, and wired via `RenderEngineAdapter`.
- **Current State:** `studio-kit.zip` is **NOT present** in the repository. Per project rules, it must NOT be invented or substituted; **owner must supply the approved archive, expected version, SHA-256 checksum, and license**.
- **Bundled Reference Engine (`REQ-BE-27`):** `server/engine/py/` + `Dockerfile.sandbox` (Python 3.11 + FFmpeg + Pillow 10.4.0, non-root `10001:10001`) exists and is preserved.

## 2. Isolated Worker Architecture
- **Deployment Target:** `framora-worker` container in [docker-compose.prod.yml](file:///C:/Users/admin/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/docker-compose.prod.yml) on Hetzner CX32 (`2048M` memory limit, `ROLE=worker`, `DATABASE_URL_WORKER`).
- **Isolation Controls:** `--network none`, `--read-only`, `--cap-drop ALL`, `--security-opt no-new-privileges`, `--pids-limit`, non-root `10001:10001`, scrubbed child env, `claim_render_job()` (`FOR UPDATE SKIP LOCKED`), bounded retries (3), and `runCreditRecoverySweep()` every 60s.
- **Status:** **BLOCKED** pending Linux Docker host provisioning and `studio-kit.zip` delivery.
