# FRAMORA — Renderer Dependency & Operational Readiness Assessment

**Operation ID:** `FR-RENDERER-RECOVERY-001`  
**Inspection Date:** 2026-11-28  
**Target Infrastructure:** Configuration B (₹3,563/mo incl. GST: Hetzner CX32 4 vCPU / 8 GB RAM + Supabase Pro + Cloudflare R2 + AWS SES + DNS) per [CONFIGURATION_B_COST_VALIDATION.md](file:///C:/Users/LAPTOP%20WORLD/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/framora/docs/infrastructure/CONFIGURATION_B_COST_VALIDATION.md) & [docker-compose.prod.yml](file:///C:/Users/LAPTOP%20WORLD/Downloads/FRAMORA/FRAMORA/FRAMORA/FRAMORA/framora/framora/docker-compose.prod.yml).

---

## 1. Host & Repository Dependency Audit

| Dependency Category | Specification Requirement | Inspected Host / Container State | Status |
|---|---|---|---|
| **Node.js / npm** | Node 20/22 LTS (`Dockerfile.app` uses `node:22-bookworm-slim`) | Windows host: `node v24.22.1`, `npm 11.19.1`; `node_modules/` installed | **Present (Host version mismatch vs Node 22 Docker)** |
| **App Packages (`package.json`)** | Express 5, BullMQ 6, pg, AWS S3 SDK, `ffmpeg-static`, Zod, Playwright/Puppeteer | `express ^5.3.0`, `bullmq ^6.7.6`, `ffmpeg-static ^5.3.0`, `@aws-sdk/client-s3 ^3.1175.0`. **Absent:** `remotion`, `@remotion/*`, `@napi-rs/canvas`, `pocketsphinx` | **Partial (No Motion Compositor Pkg)** |
| **Python & Packages** | `Dockerfile.sandbox`: `python:3.11-slim-bookworm` + `pillow==10.4.0`; target `studio-kit`: `numpy`, `pillow`, `pocketsphinx` | Windows host: `Python 3.14.9`; **`PIL`, `numpy`, `pocketsphinx`, `whisper`, `faster_whisper`, `vosk`, `scipy` ALL MISSING** (`ModuleNotFoundError`) | **Missing on Host / Only `pillow==10.4.0` in `Dockerfile.sandbox`** |
| **FFmpeg / FFprobe** | FFmpeg + FFprobe + `libx264` + `ebur128` + `blackdetect` + `freezedetect` + `loudnorm` | Windows host: `ffmpeg 9.0.2-full_build` (`exit 0`), `ffprobe 9.0.2` (`exit 0`); `Dockerfile.app` & `Dockerfile.sandbox` install Debian `ffmpeg`; **note:** `Dockerfile.app` lacks `fonts-dejavu-core` (`Dockerfile.sandbox` has it) | **Verified on Host & Sandbox Dockerfile** |
| **Browser (Remotion / Playwright)** | Required only if Remotion or Three.js renderer chosen | `playwright-core ^1.65.0` & `puppeteer-core ^25.18.1` in `package.json`, **no Chromium binary** in `Dockerfile.app` or `Dockerfile.sandbox` | **Unconfigured / Conditional** |
| **Docker Engine** | Linux Docker / gVisor (`runsc`) for disposable sandbox | `docker --version` -> **`NOT_FOUND`** (`step4b` reports `Docker Engine available: false`) | **BLOCKED (Host Absent)** |
| **Redis** | `redis:7-alpine` (`--requirepass`, `--appendonly yes`, `--maxmemory 256mb`, `--maxmemory-policy noeviction`) | `redis-cli` **`NOT_FOUND`** on host; `docker-compose.prod.yml` defines service | **BLOCKED (Host Absent)** |
| **ClamAV** | `clamav/clamav:stable` (`2048M` memory limit) | `clamscan` **`NOT_FOUND`** on host; `docker-compose.prod.yml` defines sidecar | **BLOCKED (Host Absent)** |
| **Object Storage** | Cloudflare R2 private bucket (`S3StorageProvider`) | Live R2 bucket/secrets unprovisioned; `step6-storage-provider` passed `37/37` against `[EMULATED]` local HTTP S3 server | **BLOCKED (Live Bucket Pending)** |
| **OS Compatibility** | Production Linux (`bookworm-slim`), POSIX paths, DejaVu Linux font paths | Canonical `render_shots.py` & `analyze_media.py` hardcode `/usr/share/fonts/truetype/dejavu/DejaVuSans*.ttf` (falls back to `ImageFont.load_default()` on Windows); `Dockerfile.sandbox` cannot run on this Windows host | **Linux Required** |

---

## 2. Five-Tier Readiness Separation

| Readiness Tier | Status | Evidence & Limiting Factors |
|---|---|---|
| **1. Source Completeness** | **INCOMPLETE (`RESULT C`)** | Bundled `vistoon-demo-kit@0.1.0` (`engine.ts` + `render_shots.py` + `analyze_media.py` + `jobs.ts`) implements only static Pillow text cards + 110 Hz sine bed + basic QA. Rich motion/rig rendering (`REQ-BE-28` / 13 style presets), speech forced alignment (`REQ-BE-19`), TTS (`REQ-BE-18`), integer-frame timeline & `freezedetect` (`REQ-BE-30`), and BullMQ/S3 wiring (`REQ-BE-20`, `REQ-BE-23`) are missing or incomplete. |
| **2. Dependency Completeness** | **BLOCKED** | TypeScript toolchain + `node_modules` + FFmpeg/FFprobe exist, but Python `PIL`, `numpy`, speech aligners, `@napi-rs/canvas` / `remotion`, Chromium, Docker, Redis, and ClamAV are absent from runtime/Dockerfiles as applicable. |
| **3. Local Execution Readiness** | **PARTIAL / GATED OFF** | API, PGlite/PG16 tests, static checks, and FFmpeg binary checks pass on Windows, **but** live rendering is intentionally disabled (`CLOUD_RENDER_WORKER_CONFIGURED = false`) and host Python lacks `PIL` (`render_shots.py` fails unless run inside a Python env with Pillow installed). |
| **4. Isolated Worker Readiness** | **BLOCKED** | Even on a Linux Docker host, **two code blockers** prevent safe isolated rendering: (a) `jobs.ts` never calls `sandbox-runner.ts` for production render jobs; (b) `Dockerfile.sandbox:39` (`ENTRYPOINT ["python3", "/opt/engine/render_shots.py"]`) collides with `sandbox-runner.ts:144-151` (`'python3', '/opt/engine/render_shots.py', '--adapter' ...`), and `render_shots.py` accepts positional `spec_path out_dir` for PNG output rather than `--adapter/--input/--output` MP4 output. Additionally, `worker.ts` `BullMqRenderQueue` handler only logs IDs without rendering. |
| **5. Cloud Operational Readiness (Config B)** | **BLOCKED** | Cannot operate on Configuration B (`docker-compose.prod.yml`) until Linux VM provisioning, S3/R2 bucket wiring in `jobs.ts`/`render.ts`, Redis BullMQ dispatch, ClamAV/SES provisioning, and Tier-A/Tier-B renderer container verification (`65/65` in `step4b` + real container render QA pass) are completed. |

---

## 3. Configuration B Infrastructure Compatibility Analysis

Configuration B allocates on a single **Hetzner CX32 (4 vCPU, 8 GB RAM, 80 GB NVMe, 20 TB bandwidth — ₹739/mo incl. GST)**:

- `api`: `1024M` limit
- `worker`: `2048M` limit
- `clamav`: `2048M` limit
- `redis`: `256M` (`maxmemory 256mb`)
- `caddy`: ~128M (estimated)
- **Total allocated:** ~5.45 GB of 8 GB RAM, leaving **~2.55 GB headroom** for host OS, page cache, and spawned disposable sandbox containers (remember `sandbox-runner.ts` spawns `framora-sandbox` containers with `DEFAULT_SANDBOX_CONFIG` memory limits outside the `worker` cgroup via Docker socket if enabled, though `docker-compose.prod.yml` currently omits `/var/run/docker.sock` mount on `worker`!).

**Compatibility Assessment by Renderer Choice:**

1. **If `vistoon-demo-kit@0.1.0` hardened or `2d-animation-production-studio` (`@napi-rs/canvas` + Python/FFmpeg) is used:**
   - **Compatible with Configuration B (`1–2` concurrent short renders)** once `sandbox-runner.ts`, `worker.ts`, and `jobs.ts` are fixed and worker container orchestration architecture is finalized (`docker-compose.prod.yml` currently lacks a sandbox runner/socket or rootless Docker-in-Docker sidecar decision for `worker`!). Low memory footprint (no Chromium), no external Remotion license barrier.
2. **If Remotion (`what-if-animation` / `reel-studio-kit`) is chosen:**
   - **High Resource & Licensing Risk on Configuration B:** Chromium + Remotion bundler (`WHAT_IF_ANIMATION_CONTEXT.md:89` measured `921 s` for 45.9s on 2 CPU cores) + concurrent `clamav` (2048M) inside an 8 GB CX32 leaves narrow RAM/CPU margins and increases OOM/timeout risk under concurrent requests. Moreover, Remotion requires an approved commercial company license for multi-tenant SaaS rendering (`Gap G1`).
