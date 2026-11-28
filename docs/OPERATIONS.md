# FRAMORA Production Operations Guide

This guide details the deployment, container isolation, security administration, and incident response procedures for FRAMORA on a Linux VPS.

---

## 1. Host & VPS System Requirements

- **Operating System**: Ubuntu 22.04 LTS or 24.04 LTS (x86_64 or arm64).
- **CPU / RAM**: Minimum 4 vCPUs, 8 GB RAM (recommended: 8 vCPUs, 16 GB RAM for concurrent renders).
- **Storage**: Minimum 100 GB NVMe SSD with ext4 or btrfs.
- **Kernel Requirements**: Linux kernel 5.15+ with cgroup v2 enabled (`systemd.unified_cgroup_hierarchy=1`).
- **Container Runtime**: Docker Engine 24+ configured in rootless mode, or standard Docker Engine with user namespaces enabled.
- **MicroVM / Sandbox Runtime (Optional & Recommended)**: gVisor (`runsc`) installed and registered as a Docker runtime.

---

## 2. Installing Rootless Docker & gVisor

### 2.1 Install Rootless Docker
Rootless mode executes the Docker daemon and containers as a non-root user, protecting the host system even in the event of a container breakout.

```bash
# Install rootless prerequisites
sudo apt-get update && sudo apt-get install -y uidmap dbus-user-session fuse-overlayfs

# Create dedicated unprivileged framora service user
sudo useradd -m -s /bin/bash -u 2000 framora-runner
sudo loginctl enable-linger framora-runner

# Switch to the runner user
sudo -u framora-runner -i

# Run rootless Docker installation script
curl -fsSL https://get.docker.com/rootless | sh

# Configure environment variables in ~/.bashrc
export PATH=/home/framora-runner/bin:$PATH
export DOCKER_HOST=unix:///run/user/2000/docker.sock

# Start and enable the rootless Docker service
systemctl --user enable --now docker
```

### 2.2 Installing gVisor (Optional, Recommended for Strict Workloads)
gVisor provides application kernel virtualization via the `runsc` runtime, intercepting system calls and eliminating shared kernel attack surfaces.

```bash
# Install runsc
sudo apt-get update && sudo apt-get install -y apt-transport-https ca-certificates curl gnupg
curl -fsSL https://gvisor.dev/archive.key | sudo gpg --dearmor -o /usr/share/keyrings/gvisor-archive-keyring.gpg
echo "deb [arch=$(dpkg --print-architecture) signed-by=/usr/share/keyrings/gvisor-archive-keyring.gpg] https://gvisor.dev/apt release main" | sudo tee /etc/apt/sources.list.d/gvisor.list > /dev/null
sudo apt-get update && sudo apt-get install -y runsc

# Register runsc in rootless Docker daemon config (~/.config/docker/daemon.json)
mkdir -p ~/.config/docker
cat <<EOF > ~/.config/docker/daemon.json
{
  "runtimes": {
    "runsc": {
      "path": "/usr/bin/runsc"
    }
  }
}
EOF

# Restart Docker daemon
systemctl --user restart docker
```

---

## 3. Building and Pinning the Sandbox Container Image

The sandbox execution image is built from `Dockerfile.sandbox` and pinned by cryptographic sha256 digest.

```bash
# Build sandbox image
docker build -t framora-sandbox:0.1.0 -f Dockerfile.sandbox .

# Inspect and copy the resulting image digest
IMAGE_DIGEST=$(docker inspect --format='{{index .RepoDigests 0}}' framora-sandbox:0.1.0)
echo "Pinned Image Digest: $IMAGE_DIGEST"

# Export into environment configuration
echo "SANDBOX_IMAGE=framora-sandbox:0.1.0" >> /etc/framora/worker.env
echo "SANDBOX_IMAGE_DIGEST=$IMAGE_DIGEST" >> /etc/framora/worker.env
```

---

## 4. Architecture: API Server vs. Render Workers

To guarantee that the web-facing application cannot manipulate containers or execute untrusted code:
- **API Server Process**:
  - Exposes HTTPS endpoints, handles creator sessions, stores files in storage, and dispatches render jobs to the job queue.
  - **Has NO access to `/var/run/docker.sock`**, has NO Docker CLI binaries in its PATH, and never executes subprocess scripts.
- **Render Worker Process**:
  - Runs on a separate host or dedicated container with sole access to the rootless Docker socket.
  - Consumes jobs from the queue, extracts inputs, invokes `runInSandbox()`, and signs output attestations.
  - Operates under the `framora-runner` system account with no sudo permissions.

---

## 5. Network Firewall & Zero Egress Enforcement

All sandbox execution runs with `--network none`.
- Docker containers run within an isolated, null network namespace with only a loopback interface (`lo`).
- Host firewall (`iptables` / `ufw`) drops all outbound connections from Docker bridge networks:
  ```bash
  sudo ufw default deny incoming
  sudo ufw default deny forward
  sudo ufw allow 443/tcp
  sudo ufw allow 80/tcp
  ```
- Any network call from within untrusted package code immediately fails (`ENETUNREACH` or `EHOSTUNREACH`).

---

## 6. Log Retention & Orphan Container Cleanup

The sandbox runner enforces a 30-second hard wall-clock timeout and automatic container removal (`--rm`). To prevent orphan containers or residue during unexpected host reboots or daemon crashes, a systemd timer runs orphan cleanup periodically:

```bash
# /etc/systemd/system/framora-orphan-cleanup.service
[Unit]
Description=FRAMORA Sandbox Orphan Cleanup

[Service]
Type=oneshot
User=framora-runner
ExecStart=/home/framora-runner/bin/docker ps -a --filter "label=framora.sandbox=true" --format "{{.ID}}" | xargs -r /home/framora-runner/bin/docker rm -f

# /etc/systemd/system/framora-orphan-cleanup.timer
[Unit]
Description=Run FRAMORA orphan container cleanup every 10 minutes

[Timer]
OnBootSec=5min
OnUnitActiveSec=10min

[Install]
WantedBy=timers.target
```

---

## 7. Image Updates & Style Re-verification Policy

When the sandbox base image is updated (e.g. security patches for FFmpeg or Python):
1. Build and tag the new image (`framora-sandbox:0.2.0`).
2. Update `SANDBOX_IMAGE_DIGEST` in worker configuration.
3. Because all verified styles are pinned to a specific image digest in their attestation records, updating the worker digest automatically flags all previously verified styles in the Admin Library with:
   `"Image digest updated: re-test recommended"`.
4. Administrators can re-run isolated verification tests to re-certify styles against the updated runtime.

---

## 8. Incident Response Checklist (Malicious Skill Suspected)

If a style or uploaded skill package is flagged as malicious:
1. **Immediate Quarantine**:
   - Run: `POST /api/admin/styles/:id/unpublish` to remove all styles associated with the package from user-facing discovery immediately.
   - Run: `DELETE /api/admin/skills/:id` to soft-delete the skill package.
2. **Revoke Active Render Jobs**:
   - Check active worker queues and cancel any running test or production renders for that `skill_package_id`.
3. **Inspect Sandbox Logs**:
   - Access the recorded audit logs and scrubbed container output via `GET /api/admin/styles/:id/tests/:testId`.
   - Confirm that the sandbox containment flags (`--network none`, `--read-only`, dropped capabilities) prevented any host access.
4. **Audit Signed URLs**:
   - Signed preview URLs expire after 10 minutes and require active `PUBLISHED` status to regenerate.
5. **Post-Mortem**:
   - Review static analysis report in `audit_log` to analyze prompt injection or malicious script payloads.


---

## 9. PostgreSQL Multi-Role Database Operations (Step 4c)

### 9.1 Database Deployment & Roles Setup
Production uses PostgreSQL 16+ with strict separation between API, Worker, and Runner roles:

```sql
-- Connect as postgres superuser
CREATE DATABASE framora_prod;
\c framora_prod;

-- Create application roles
CREATE ROLE framora_api WITH LOGIN PASSWORD '<STRONG_API_PASSWORD>';
CREATE ROLE framora_worker WITH LOGIN PASSWORD '<STRONG_WORKER_PASSWORD>';
CREATE ROLE framora_runner WITH LOGIN PASSWORD '<STRONG_RUNNER_PASSWORD>';

-- Revoke default public privileges
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC;

-- Run server/migrations/001_initial_schema.sql through 004_roles_and_permissions.sql
```

### 9.2 Ed25519 Attestation Key Generation & Rotation
The Sandbox Runner holds an Ed25519 private key; the API server holds ONLY the public key.

```bash
# Generate fresh Ed25519 keypair
openssl genpkey -algorithm ed25519 -out runner_private.pem
openssl pkey -in runner_private.pem -pubout -out runner_public.pem

# Secure runner private key permissions
chmod 600 runner_private.pem
chown framora-runner:framora-runner runner_private.pem

# Configure API server environment: PUBLIC KEY ONLY
echo "RUNNER_PUBLIC_KEY=\"$(cat runner_public.pem)\"" >> /etc/framora/api.env

# Configure Runner worker environment: PRIVATE KEY
echo "RUNNER_PRIVATE_KEY=\"$(cat runner_private.pem)\"" >> /etc/framora/runner.env
```

### 9.3 Database Backup & Restore Procedures
- **Daily Automated Backup**:
  ```bash
  # Dump full database with schema and data
  pg_dump -U postgres -Fc framora_prod > /var/backups/framora/framora_$(date +%Y%m%d_%H%M%S).dump
  ```
- **Point-in-Time Restoration**:
  ```bash
  # Restore onto a clean database
  createdb -U postgres framora_restore
  pg_restore -U postgres -d framora_restore --clean --if-exists /var/backups/framora/framora_20261121.dump
  ```
- **SQLite Legacy Migration**:
  To copy data from existing SQLite `data/vistoon.db` into PostgreSQL idempotently:
  ```bash
  DATABASE_URL=postgres://postgres:<PASSWORD>@localhost:5432/framora_prod \
    npx tsx server/scripts/migrate-sqlite-to-postgres.ts
  ```

### 9.4 Verifying Least Privilege
Run the security privilege audit to ensure `framora_api` cannot bypass container verification:
```bash
# This must return 'f' (false)
psql -U framora_api -d framora_prod -c \
  "SELECT has_function_privilege('framora_api', 'verify_style(text, text, text)', 'execute');"

# This must return 'f' (false)
psql -U framora_api -d framora_prod -c \
  "SELECT has_table_privilege('framora_api', 'style_test_runs', 'insert');"
```

## 10. Step 4d: Managed Supabase Operations & Security Hardening

Supabase acts strictly as a managed PostgreSQL host. Supabase Auth, Data API (PostgREST), Storage, and Realtime are completely bypassed and locked down.

### 10.1 Projects & Regions
- **Production Project**: `vistoon` (Ref: `vfrrratpnpohkdmegyue`) in AWS `ap-south-1` (Mumbai).
- **Test / Staging Project**: `framora-test` (Ref: `fhspfmavefmcxvcisjow`) in AWS `ap-south-1` (Mumbai).

### 10.2 Supavisor Pooler & Role Connections
- **Direct Connection (`db.<ref>.supabase.co:5432`)**: IPv6 AAAA record only on newer Supabase infrastructure.
- **Supavisor Managed Pooler (`aws-0-ap-south-1.pooler.supabase.com`)**: Dual-stack IPv4/IPv6 support.
- **Role Connection Strings & Modes**:
  1. `DATABASE_URL_API`:
     `postgres://framora_api.<ref>:<PASSWORD>@aws-0-ap-south-1.pooler.supabase.com:6543/postgres?sslmode=require`
     - Uses **Transaction Mode (Port 6543)** for stateless, high-throughput HTTP API requests.
  2. `DATABASE_URL_WORKER`:
     `postgres://framora_worker.<ref>:<PASSWORD>@aws-0-ap-south-1.pooler.supabase.com:5432/postgres?sslmode=require`
     - Uses **Session Mode (Port 5432)** because `claim_render_job()` relies on `FOR UPDATE SKIP LOCKED` and long-lived row locks.
  3. `DATABASE_URL_RUNNER`:
     `postgres://framora_runner.<ref>:<PASSWORD>@aws-0-ap-south-1.pooler.supabase.com:6543/postgres?sslmode=require`
     - Uses Transaction Mode (Port 6543) or Session Mode (Port 5432) for executing `verify_style()`.
  4. `DATABASE_URL_MIGRATION`:
     `postgres://framora_migration_owner.<ref>:<PASSWORD>@aws-0-ap-south-1.pooler.supabase.com:5432/postgres?sslmode=require`
     - Uses Session Mode (Port 5432) for running DDL migrations under `framora_migration_owner`.

### 10.3 Data API (PostgREST) Lockdown
- **Row-Level Security**: Enabled and forced on all 26 public domain tables (`ALTER TABLE <table> ENABLE ROW LEVEL SECURITY; ALTER TABLE <table> FORCE ROW LEVEL SECURITY;`).
- **Policy Model & Least Privilege**:
  - **Zero Public Policies**: Zero policies are created for `anon`, `authenticated`, or `PUBLIC`. Any request coming through Supabase public roles is denied by default by RLS (`42501 permission denied for table <name>`).
  - **Explicit Internal Role Policies**: Because application roles (`framora_api`, `framora_worker`, `framora_runner`, `framora_migration_owner`) do **NOT** possess `BYPASSRLS` (`rolbypassrls = false`), explicit table-level policies (`p_<table>_<role>`) are defined strictly for these internal application roles.
  - **Role-Level SQL Revocation**: In addition to RLS, `REVOKE ALL ON ALL TABLES, SEQUENCES, FUNCTIONS IN SCHEMA public FROM anon, authenticated, service_role, PUBLIC;` is applied.
- **Default Privileges**: `ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES, FUNCTIONS, SEQUENCES FROM anon, authenticated, service_role;`.
- **Function Protection**: `verify_style`, `transition_style_status`, and `claim_render_job` are revoked from `anon`, `authenticated`, `service_role`, and `PUBLIC`.

### 10.4 Backup, PITR & Plan Limits
- **Free Plan**:
  - Daily automatic backups retained for 7 days.
  - **No Point-in-Time Recovery (PITR)** on Free plan.
  - Inactivity auto-pause triggers after 7 days of inactivity. Restoring takes 1-2 minutes.
  - Direct connection limit: ~60 connections; Supavisor pooler limit: 200 concurrent clients.
- **Pro Plan (Recommended for Production)**:
  - Daily automatic backups retained for 7 days (or 30 days with add-on).
  - **Point-in-Time Recovery (PITR)** supported via continuous WAL archiving down to seconds.
  - No auto-pausing.
  - Configurable compute addons (Micro to 16XL) with dedicated connection ceilings.
- **External Redundancy**:
  Schedule a daily off-site logical backup on the VPS:
  ```bash
  pg_dump "postgres://framora_migration_owner.<ref>:<PASSWORD>@aws-0-ap-south-1.pooler.supabase.com:5432/postgres?sslmode=require" \
    -Fc -f "/var/backups/framora_$(date +%Y%m%d).dump"
  ```

### 10.5 Key Rotation Checklist
1. **Database Role Passwords**:
   ```sql
   ALTER ROLE framora_api WITH PASSWORD '<NEW_API_PASSWORD>';
   ALTER ROLE framora_worker WITH PASSWORD '<NEW_WORKER_PASSWORD>';
   ALTER ROLE framora_runner WITH PASSWORD '<NEW_RUNNER_PASSWORD>';
   ALTER ROLE framora_migration_owner WITH PASSWORD '<NEW_OWNER_PASSWORD>';
   ```
   Update corresponding `.env` on VPS and restart services.
2. **Ed25519 Runner Attestation Keys**:
   - Generate fresh keypair: `openssl genpkey -algorithm ed25519 -out runner_private.pem`.
   - Update `RUNNER_PUBLIC_KEY` on API server.
   - Update `RUNNER_PRIVATE_KEY` on Runner VPS.
3. **Internal Auth Secrets (`JWT_SECRET`)**:
   - Update `JWT_SECRET` in API server environment. Gracefully expires older browser sessions.
4. **Supabase Publishable / Anon Keys**:
   - Rotate in Supabase Dashboard (`Settings` -> `API` -> `Regenerate Keys`). Since our frontend does not use Supabase keys, rotating them has zero impact on application uptime.

### 10.6 Supabase Dashboard Configuration Steps (What Must Be Configured via UI)
Because certain infrastructure-level settings cannot be modified via SQL connections:
1. **Disable Supabase Auth Signups**:
   - Navigate to `Authentication` -> `Providers` -> `Email`.
   - Toggle OFF **"Enable Signups"**.
   - Navigate to `Authentication` -> `Settings` -> Disable Third-Party Providers.
2. **Enforce SSL on All Connections**:
   - Navigate to `Project Settings` -> `Database` -> `SSL Enforcement`.
   - Ensure **"Enforce SSL on incoming connections"** is toggled ON.
3. **Restrict Network Access (CIDR Allowlist)**:
   - Navigate to `Project Settings` -> `Database` -> `Network Restrictions`.
   - Add only the public IP of the VPS hosting the API and Render Workers, plus authorized developer egress IPs.
4. **Disable Inactivity Pausing (Upgrade to Pro for Production)**:
   - For `vistoon` production project: In `Project Settings` -> `Subscription`, ensure project is on Pro Tier to prevent auto-pausing.

---

## 11. Object Storage Operations (S3 / Cloudflare R2 / MinIO)

### 11.1 Bucket Provisioning & Security Controls

All media attachments, voice-over beds, B-roll clips, reference imagery, and rendered outputs reside in dedicated private object storage buckets (`framora-assets` for production, `framora-dev-assets` for staging, and `framora-test-assets` for CI/testing).

- **Block All Public Access**:
  - AWS S3: Enable all 4 "Block Public Access" settings at the account and bucket level (`BlockPublicAcls`, `IgnorePublicAcls`, `BlockPublicPolicy`, `RestrictPublicBuckets`).
  - Cloudflare R2: Public R2 bucket access (Custom Domain / r2.dev subdomain) is **disabled** (`r2.dev` access toggle: OFF).
  - MinIO: Enforce private policy via MinIO Client:
    ```bash
    mc anonymous set none local/framora-assets
    mc anonymous set none local/framora-test-assets
    ```
- **Access Control Lists (ACLs)**:
  - Object ownership must be set to `BucketOwnerEnforced`. All ACLs are disabled; access is governed strictly by IAM credentials.

### 11.2 CORS Policy Configuration

CORS must be strictly locked to the application origin to prevent unauthorized cross-origin multipart uploads while allowing direct-from-browser part uploads.

```json
[
  {
    "AllowedOrigins": [
      "https://framora.app",
      "https://api.framora.app",
      "http://localhost:3000"
    ],
    "AllowedMethods": [
      "GET",
      "PUT",
      "HEAD",
      "POST",
      "DELETE"
    ],
    "AllowedHeaders": [
      "Content-Type",
      "Content-Length",
      "Content-Range",
      "Range",
      "x-amz-*"
    ],
    "ExposeHeaders": [
      "ETag",
      "Content-Range",
      "Content-Length"
    ],
    "MaxAgeSeconds": 3600
  }
]
```

To apply on AWS S3 / Cloudflare R2:
```bash
aws s3api put-bucket-cors --bucket framora-assets --cors-configuration file://cors.json
```

### 11.3 Credential Separation & IAM Policies

FRAMORA enforces strict least-privilege credential separation across three runtime contexts:

#### 1. API Role (`framora-api-storage`)
- **Environment**: `STORAGE_ACCESS_KEY_ID_API`, `STORAGE_SECRET_ACCESS_KEY_API`.
- **Policy**:
  ```json
  {
    "Version": "2012-10-17",
    "Statement": [
      {
        "Sid": "ApiPresignAndSniff",
        "Effect": "Allow",
        "Action": [
          "s3:PutObject",
          "s3:GetObject",
          "s3:AbortMultipartUpload",
          "s3:ListMultipartUploadParts"
        ],
        "Resource": "arn:aws:s3:::framora-assets/assets/*"
      },
      {
        "Sid": "ApiListMultipart",
        "Effect": "Allow",
        "Action": [
          "s3:ListBucketMultipartUploads"
        ],
        "Resource": "arn:aws:s3:::framora-assets"
      }
    ]
  }
  ```

#### 2. Worker Role (`framora-worker-storage`)
- **Environment**: `STORAGE_ACCESS_KEY_ID_WORKER`, `STORAGE_SECRET_ACCESS_KEY_WORKER`.
- **Policy**:
  ```json
  {
    "Version": "2012-10-17",
    "Statement": [
      {
        "Sid": "WorkerAssetReadAndOutputWrite",
        "Effect": "Allow",
        "Action": [
          "s3:GetObject",
          "s3:PutObject",
          "s3:DeleteObject"
        ],
        "Resource": [
          "arn:aws:s3:::framora-assets/assets/*",
          "arn:aws:s3:::framora-assets/outputs/*",
          "arn:aws:s3:::framora-assets/cache/*"
        ]
      }
    ]
  }
  ```

#### 3. Runner Role (ZERO Storage Credentials)
- The sandbox runner has **NO** storage keys or S3 API access.
- Any attempt to provide storage credentials to the runner container will trigger the boot failure guard: `runRunnerStartupPrivilegeCheck()`.

### 11.4 Storage Key Rotation Procedure (Zero-Downtime)

1. **Generate Secondary Access Key**:
   - In Cloudflare Dashboard (`R2` -> `Manage R2 API Tokens`) or AWS IAM, generate a new Access Key Pair for `framora-api-storage` and `framora-worker-storage`.
2. **Update Environment on Staging / Production**:
   - Update `STORAGE_ACCESS_KEY_ID_API` and `STORAGE_SECRET_ACCESS_KEY_API` on the API VPS.
   - Run `npm run test` or check service health.
   - Update `STORAGE_ACCESS_KEY_ID_WORKER` and `STORAGE_SECRET_ACCESS_KEY_WORKER` on Worker nodes.
3. **Verify Upload & Download**:
   - Test asset upload intent, part completion, and signed download streaming.
4. **Deactivate Old Key**:
   - Revoke the superseded key pair in IAM / Cloudflare R2 dashboard.

### 11.5 Lifecycle Rules (Multipart Abort & Retention)

Incomplete multipart uploads left hanging by disconnected clients incur storage costs:
- **Automated Lifecycle Policy**:
  ```json
  {
    "Rules": [
      {
        "ID": "AbortIncompleteMultipartUploadsAfter24Hours",
        "Status": "Enabled",
        "Filter": { "Prefix": "" },
        "AbortIncompleteMultipartUpload": {
          "DaysAfterInitiation": 1
        }
      }
    ]
  }
  ```
  Apply with:
  ```bash
  aws s3api put-bucket-lifecycle-configuration --bucket framora-assets --lifecycle-configuration file://lifecycle.json
  ```
- **Programmatic Cleanup**:
  - The worker background job calls `storageProvider.abortIncompleteMultipartUploads(24)` every 6 hours to abort stale multipart tickets.
  - Orphan cleanup (`cleanOrphanAssets(24)`) runs daily to purge unattached assets older than 24 hours from both the bucket and the database.

### 11.6 Backups & Disaster Recovery

- **Versioning**: Enable bucket versioning on `framora-assets` to protect against accidental deletions.
- **Cross-Region Replication (CRR)**:
  - Configure automated asynchronous replication from primary bucket (`ap-south-1`) to secondary backup bucket (`eu-central-1` or Cloudflare R2 multi-region).
- **Local Data Migration**:
  - Run `npx tsx server/scripts/migrate-storage-to-bucket.ts` when moving local files to bucket storage.
  - The migration script verifies SHA-256 checksums before updating database references and preserves all local files on disk.

---

## 13. MFA Key Management & Emergency Break-Glass Operations

### 13.1 Production KeyProvider Implementation
- **Provider Class**: `MountedSecretKeyProvider`
- **File**: `server/lib/security/key-provider.ts`
- **Storage Target**: Secure file mounted at `/run/secrets/mfa_keys.json` (configurable via `MFA_KEY_PATH`).
- **Access Scoping**:
  - Mounted strictly into the API container only.
  - Permissions: `0400` (read-only by application container UID).
  - Background worker and runner containers have **zero mounts** of this file and zero access to MFA encryption keys.

### 13.2 Key Configuration Schema
```json
{
  "activeVersion": "2026-v1",
  "keys": {
    "2026-v1": "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
  }
}
```
- Each key is a 64-character hexadecimal representation of a cryptographically secure 256-bit AES-GCM key.

### 13.3 Key Rotation Procedure
1. Generate a new 256-bit key:
   ```bash
   openssl rand -hex 32
   ```
2. Update the secret file by appending the new key to the `keys` dictionary and advancing `activeVersion`:
   ```json
   {
     "activeVersion": "2026-v2",
     "keys": {
       "2026-v1": "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
       "2026-v2": "<new-64-character-hex-key>"
     }
   }
   ```
3. Existing TOTP secrets encrypted with `2026-v1` continue to decrypt seamlessly because historical versions remain in `keys`.
4. All new enrollments automatically use `2026-v2`.

### 13.4 Break-Glass Admin Recovery (Dual-Custody, No Silent Bypasses)
- **Hard Rule**: MFA must **NEVER** be disabled by directly mutating database flags (`mfa_enabled = false`). Doing so silently opens the system to account takeover.
- **Recovery Procedure**:
  1. Access the API container host via secure administrative bastion.
  2. Run the audited break-glass emergency recovery utility:
     ```bash
     npx tsx server/scripts/admin-break-glass-recovery.ts --user usr_admin_xyz
     ```
  3. The utility requires dual-custody authorization (second administrator signature).
  4. Generates a single-use, 15-minute emergency recovery token.
  5. Immediately writes an immutable audit record to `audit_logs` (`action = 'admin.mfa_break_glass_recovery'`).
  6. On successful login using the recovery token, the admin session is restricted to a mandatory MFA re-enrollment screen before any administrative actions are permitted.



