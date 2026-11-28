-- FRAMORA Schema Migration 001: Initial Schema
-- PostgreSQL with strict typed schemas, foreign keys, and indexes

-- Enable implicit integer-to-boolean coercion for seamless compatibility
DO $$
BEGIN
  UPDATE pg_cast SET castcontext = 'i' 
  WHERE castsource = 'integer'::regtype AND casttarget = 'boolean'::regtype;
EXCEPTION WHEN OTHERS THEN
  NULL;
END $$;

CREATE TABLE IF NOT EXISTS schema_migrations (
  version TEXT PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user','admin')),
  avatar_color TEXT NOT NULL DEFAULT '#D97757',
  plan TEXT NOT NULL DEFAULT 'beta',
  mfa_secret TEXT,
  mfa_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended','deleted')),
  theme TEXT NOT NULL DEFAULT 'dark',
  reset_token TEXT,
  reset_token_expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_login_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  user_agent TEXT,
  ip TEXT,
  mfa_passed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  actor_id TEXT,
  actor_email TEXT,
  action TEXT NOT NULL,
  entity_type TEXT,
  entity_id TEXT,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at DESC);

CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  format TEXT NOT NULL DEFAULT 'short' CHECK (format IN ('short','long')),
  language TEXT NOT NULL DEFAULT 'en' CHECK (language IN ('en','hi','hinglish')),
  niche TEXT NOT NULL DEFAULT '',
  aspect_ratio TEXT NOT NULL DEFAULT '9:16',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','archived')),
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_projects_user ON projects(user_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_projects_user_archived ON projects(user_id, is_archived, deleted_at, updated_at DESC);

CREATE TABLE IF NOT EXISTS conversations (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL DEFAULT 'Untitled Video',
  selected_style_id TEXT,
  visual_mode TEXT NOT NULL DEFAULT 'custom',
  editing_mode BOOLEAN NOT NULL DEFAULT FALSE,
  aspect_ratio TEXT NOT NULL DEFAULT '9:16',
  direction_mode TEXT NOT NULL DEFAULT 'ask',
  last_right_panel_tab TEXT NOT NULL DEFAULT 'diff',
  right_panel_open BOOLEAN NOT NULL DEFAULT FALSE,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_conversations_user ON conversations(user_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_conversations_proj ON conversations(project_id, deleted_at, updated_at DESC);

CREATE TABLE IF NOT EXISTS conversation_messages (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  user_id TEXT,
  role TEXT NOT NULL CHECK (role IN ('user','assistant')),
  content TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'sent',
  feedback TEXT,
  structured_parts JSONB,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_conversation_messages_order ON conversation_messages(conversation_id, created_at, id);
CREATE INDEX IF NOT EXISTS idx_conv_messages_conv ON conversation_messages(conversation_id, created_at);

CREATE TABLE IF NOT EXISTS project_assets (
  id TEXT PRIMARY KEY,
  project_id TEXT REFERENCES projects(id) ON DELETE CASCADE,
  conversation_id TEXT,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('voiceover','reference_video','reference_image','skill_package','other')),
  filename TEXT NOT NULL,
  original_name TEXT NOT NULL,
  mime TEXT NOT NULL,
  detected_mime TEXT NOT NULL,
  size BIGINT NOT NULL,
  duration DOUBLE PRECISION,
  width INTEGER,
  height INTEGER,
  checksum TEXT NOT NULL,
  storage_key TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'ready' CHECK (status IN ('quarantine','ready','rejected')),
  meta JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_assets_project ON project_assets(project_id);
CREATE INDEX IF NOT EXISTS idx_assets_user ON project_assets(user_id);
CREATE INDEX IF NOT EXISTS idx_assets_conv ON project_assets(conversation_id);

CREATE TABLE IF NOT EXISTS scripts (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  language TEXT NOT NULL,
  format TEXT NOT NULL,
  target_type TEXT NOT NULL DEFAULT 'words' CHECK (target_type IN ('words','characters')),
  target_count INTEGER NOT NULL,
  actual_count INTEGER NOT NULL DEFAULT 0,
  count_pass BOOLEAN NOT NULL DEFAULT FALSE,
  correction_rounds INTEGER NOT NULL DEFAULT 0,
  score INTEGER,
  score_report JSONB,
  version INTEGER NOT NULL DEFAULT 1,
  dna_collection_id TEXT,
  parent_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_scripts_project ON scripts(project_id, created_at DESC);

CREATE TABLE IF NOT EXISTS dna_collections (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS dna_transcripts (
  id TEXT PRIMARY KEY,
  collection_id TEXT NOT NULL REFERENCES dna_collections(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  niche TEXT NOT NULL DEFAULT '',
  source_note TEXT NOT NULL DEFAULT '',
  content TEXT NOT NULL,
  word_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS dna_findings (
  id TEXT PRIMARY KEY,
  collection_id TEXT NOT NULL REFERENCES dna_collections(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  technique TEXT NOT NULL,
  explanation TEXT NOT NULL,
  evidence JSONB NOT NULL DEFAULT '[]'::jsonb,
  counterexamples TEXT NOT NULL DEFAULT '',
  sample_count INTEGER NOT NULL DEFAULT 0,
  confidence DOUBLE PRECISION NOT NULL DEFAULT 0.5,
  status TEXT NOT NULL DEFAULT 'proposed' CHECK (status IN ('proposed','accepted','rejected')),
  user_edited BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS reference_profiles (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  profile JSONB NOT NULL DEFAULT '{}'::jsonb,
  source_asset_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  rights_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
  version INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS packages (
  id TEXT PRIMARY KEY,
  uploaded_by TEXT NOT NULL REFERENCES users(id),
  kind TEXT NOT NULL CHECK (kind IN ('skill','setup')),
  name TEXT NOT NULL,
  version TEXT NOT NULL DEFAULT '0.1.0',
  storage_key TEXT NOT NULL,
  sha256 TEXT NOT NULL,
  size BIGINT NOT NULL,
  status TEXT NOT NULL DEFAULT 'imported',
  inventory JSONB NOT NULL DEFAULT '{}'::jsonb,
  capabilities JSONB NOT NULL DEFAULT '[]'::jsonb,
  report JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS animation_skills (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  version TEXT NOT NULL DEFAULT '1.0.0',
  asset_id TEXT REFERENCES project_assets(id) ON DELETE SET NULL,
  storage_key TEXT NOT NULL,
  checksum TEXT NOT NULL,
  size BIGINT NOT NULL,
  status TEXT NOT NULL DEFAULT 'uploaded' CHECK (status IN ('uploaded', 'extracting', 'analyzing', 'analyzed', 'failed')),
  progress INTEGER NOT NULL DEFAULT 0,
  status_message TEXT NOT NULL DEFAULT '',
  inventory JSONB NOT NULL DEFAULT '{}'::jsonb,
  warnings JSONB NOT NULL DEFAULT '[]'::jsonb,
  report JSONB NOT NULL DEFAULT '{}'::jsonb,
  uploaded_by TEXT NOT NULL REFERENCES users(id),
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_skills_checksum ON animation_skills(checksum);
CREATE INDEX IF NOT EXISTS idx_skills_status ON animation_skills(status, deleted_at);

CREATE TABLE IF NOT EXISTS animation_styles (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  setup_package_id TEXT,
  skill_package_id TEXT,
  skill_id TEXT REFERENCES animation_skills(id) ON DELETE SET NULL,
  package_version TEXT DEFAULT '1.0.0',
  capabilities JSONB NOT NULL DEFAULT '[]'::jsonb,
  ratios JSONB NOT NULL DEFAULT '["9:16"]'::jsonb,
  resolutions JSONB NOT NULL DEFAULT '["1080x1920"]'::jsonb,
  thumbnail TEXT,
  example_video_key TEXT,
  example_status TEXT NOT NULL DEFAULT 'placeholder' CHECK (example_status IN ('placeholder','uploaded','test_render')),
  status TEXT NOT NULL DEFAULT 'DISCOVERED' CHECK (status IN ('DISCOVERED','discovered','TESTED','testing','VERIFIED','verified','PUBLISHED','published','UNPUBLISHED','unpublished','FAILED_TEST','failed_test','draft','analyzing','needs_review','disabled','archived')),
  version INTEGER NOT NULL DEFAULT 1,
  evidence JSONB NOT NULL DEFAULT '[]'::jsonb,
  tags JSONB NOT NULL DEFAULT '[]'::jsonb,
  limits JSONB NOT NULL DEFAULT '[]'::jsonb,
  dependencies JSONB NOT NULL DEFAULT '[]'::jsonb,
  published BOOLEAN NOT NULL DEFAULT FALSE,
  confidence DOUBLE PRECISION NOT NULL DEFAULT 1.0,
  discarded_evidence JSONB NOT NULL DEFAULT '[]'::jsonb,
  qa_report JSONB,
  test_run_id TEXT,
  verified_at TIMESTAMPTZ,
  published_at TIMESTAMPTZ,
  current_adapter_id TEXT,
  current_adapter_hash TEXT,
  verified_package_hash TEXT,
  verified_adapter_hash TEXT,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_styles_skill ON animation_styles(skill_id, status);
CREATE INDEX IF NOT EXISTS idx_styles_status ON animation_styles(status, deleted_at);

CREATE TABLE IF NOT EXISTS style_adapters (
  id TEXT PRIMARY KEY,
  style_id TEXT NOT NULL REFERENCES animation_styles(id) ON DELETE CASCADE,
  version INTEGER NOT NULL DEFAULT 1,
  tier TEXT NOT NULL CHECK (tier IN ('A', 'B')),
  status TEXT NOT NULL DEFAULT 'ready' CHECK (status IN ('pending', 'building', 'ready', 'failed')),
  schema_version TEXT NOT NULL DEFAULT '1.0.0',
  adapter_hash TEXT NOT NULL,
  package_hash TEXT NOT NULL,
  evidence_hash TEXT NOT NULL,
  prompt_version TEXT NOT NULL DEFAULT '1.0.0',
  definition JSONB NOT NULL DEFAULT '{}'::jsonb,
  entrypoint TEXT,
  declared_inputs JSONB NOT NULL DEFAULT '[]'::jsonb,
  limits JSONB NOT NULL DEFAULT '{}'::jsonb,
  builder_log TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(style_id, version)
);
CREATE INDEX IF NOT EXISTS idx_adapters_style_ver ON style_adapters(style_id, version DESC);
CREATE INDEX IF NOT EXISTS idx_adapters_hash ON style_adapters(adapter_hash);

ALTER TABLE animation_styles 
  DROP CONSTRAINT IF EXISTS fk_animation_styles_adapter,
  ADD CONSTRAINT fk_animation_styles_adapter FOREIGN KEY (current_adapter_id) REFERENCES style_adapters(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS style_samples (
  id TEXT PRIMARY KEY,
  style_id TEXT NOT NULL REFERENCES animation_styles(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  asset_id TEXT REFERENCES project_assets(id) ON DELETE SET NULL,
  storage_key TEXT NOT NULL,
  preview_key TEXT,
  poster_key TEXT,
  is_primary BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  rights_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
  duration DOUBLE PRECISION,
  width INTEGER,
  height INTEGER,
  fps DOUBLE PRECISION,
  codec TEXT,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_samples_style ON style_samples(style_id, deleted_at, sort_order);
CREATE UNIQUE INDEX IF NOT EXISTS idx_samples_primary ON style_samples(style_id) WHERE is_primary = TRUE AND deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS style_test_runs (
  id TEXT PRIMARY KEY,
  style_id TEXT NOT NULL REFERENCES animation_styles(id) ON DELETE CASCADE,
  actor_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK (status IN ('running', 'passed', 'failed', 'blocked', 'cancelled')),
  environment TEXT NOT NULL DEFAULT 'dev_stub',
  isolation_type TEXT NOT NULL DEFAULT 'dev_stub' CHECK (isolation_type IN ('dev_stub', 'container', 'microvm')),
  adapter_id TEXT REFERENCES style_adapters(id) ON DELETE SET NULL,
  adapter_hash TEXT,
  package_hash TEXT,
  input_hash TEXT,
  input_spec JSONB NOT NULL DEFAULT '{}'::jsonb,
  output_asset_id TEXT REFERENCES project_assets(id) ON DELETE SET NULL,
  log_asset_id TEXT REFERENCES project_assets(id) ON DELETE SET NULL,
  checks_report JSONB NOT NULL DEFAULT '{}'::jsonb,
  duration_ms INTEGER DEFAULT 0,
  error_message TEXT,
  attestation JSONB,
  attestation_signature TEXT,
  runtime TEXT,
  image_digest TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_test_runs_style ON style_test_runs(style_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_test_runs_status ON style_test_runs(status);

ALTER TABLE animation_styles 
  DROP CONSTRAINT IF EXISTS fk_animation_styles_test_run,
  ADD CONSTRAINT fk_animation_styles_test_run FOREIGN KEY (test_run_id) REFERENCES style_test_runs(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS conversation_style_preferences (
  conversation_id TEXT PRIMARY KEY REFERENCES conversations(id) ON DELETE CASCADE,
  style_id TEXT REFERENCES animation_styles(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS style_tests (
  id TEXT PRIMARY KEY,
  style_id TEXT NOT NULL REFERENCES animation_styles(id) ON DELETE CASCADE,
  status TEXT NOT NULL,
  sandbox JSONB NOT NULL DEFAULT '{}'::jsonb,
  results JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS video_projects (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  script_id TEXT REFERENCES scripts(id) ON DELETE SET NULL,
  style_id TEXT REFERENCES animation_styles(id) ON DELETE SET NULL,
  reference_profile_id TEXT REFERENCES reference_profiles(id) ON DELETE SET NULL,
  voiceover_asset_id TEXT REFERENCES project_assets(id) ON DELETE SET NULL,
  aspect_ratio TEXT NOT NULL DEFAULT '9:16',
  resolution TEXT NOT NULL DEFAULT '1080x1920',
  episode_json JSONB,
  words_json JSONB,
  timeline_json JSONB,
  storyboard_round INTEGER NOT NULL DEFAULT 0,
  auto_approve BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'draft',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS render_jobs (
  id TEXT PRIMARY KEY,
  video_project_id TEXT NOT NULL REFERENCES video_projects(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'draft',
  progress INTEGER NOT NULL DEFAULT 0,
  engine TEXT NOT NULL DEFAULT 'framora-engine@0.1.0',
  attempts INTEGER NOT NULL DEFAULT 0,
  max_retries INTEGER NOT NULL DEFAULT 3,
  retry_count INTEGER NOT NULL DEFAULT 0,
  visibility_timeout_sec INTEGER NOT NULL DEFAULT 300,
  claimed_at TIMESTAMPTZ,
  claimed_by TEXT,
  dead_lettered_at TIMESTAMPTZ,
  idempotency_key TEXT,
  workspace TEXT,
  error_user TEXT,
  error_admin TEXT,
  cache_hits INTEGER NOT NULL DEFAULT 0,
  cache_misses INTEGER NOT NULL DEFAULT 0,
  queued_at TIMESTAMPTZ,
  started_at TIMESTAMPTZ,
  finished_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_jobs_user ON render_jobs(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_jobs_project ON render_jobs(project_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_jobs_idem ON render_jobs(user_id, idempotency_key) WHERE idempotency_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_jobs_queue ON render_jobs(status, claimed_at, created_at);

CREATE TABLE IF NOT EXISTS render_events (
  id TEXT PRIMARY KEY,
  job_id TEXT NOT NULL REFERENCES render_jobs(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  message TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_events_job ON render_events(job_id, created_at);

CREATE TABLE IF NOT EXISTS render_outputs (
  id TEXT PRIMARY KEY,
  job_id TEXT NOT NULL REFERENCES render_jobs(id) ON DELETE CASCADE,
  storage_key TEXT NOT NULL,
  size BIGINT NOT NULL,
  duration DOUBLE PRECISION NOT NULL,
  width INTEGER NOT NULL,
  height INTEGER NOT NULL,
  codec TEXT NOT NULL,
  qa_report JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS usage_records (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  quantity DOUBLE PRECISION NOT NULL,
  unit TEXT NOT NULL,
  cost_usd DOUBLE PRECISION NOT NULL DEFAULT 0,
  meta JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_usage_user ON usage_records(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

INSERT INTO schema_migrations (version, applied_at)
VALUES ('001_initial_schema', NOW())
ON CONFLICT (version) DO NOTHING;
