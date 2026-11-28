#!/usr/bin/env bash
# Idempotent dependency repair.
#
# Why this exists: the workspace snapshot excludes node_modules/, .cache/ and
# .npm/, so every fresh sandbox restore arrives with the source tree and the
# database intact but dependency-free. Without this, `npm start` fails with
# "Cannot find module 'express'" and the preview reads as expired.
#
# Skips the install when node_modules matches the current package-lock.json
# hash, so warm starts are ~50ms instead of ~90s.
set -uo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.." || exit 1

STAMP="node_modules/.deps-stamp"
WANT="$(sha256sum package-lock.json | cut -d' ' -f1)"

if [ -d node_modules ] && [ -f "$STAMP" ] && [ "$(cat "$STAMP")" = "$WANT" ]; then
  # Presence of the stamp is not enough: a partially-snapshotted tree can keep
  # the stamp while losing the tree. Verify the two native/binary deps that
  # actually break at runtime.
  if [ -f node_modules/express/package.json ] \
     && [ -f node_modules/ffmpeg-static/ffmpeg ] \
     && node -e "require('better-sqlite3')(':memory:').exec('create table t(a)')" 2>/dev/null; then
    exit 0
  fi
  echo "[deps] stamp matched but tree is incomplete -> reinstalling"
fi

echo "[deps] installing dependencies (this happens once per fresh sandbox)..."
# --no-audit/--no-fund keep the output quiet; CI=true stops npm rewriting the lockfile.
if ! CI=true npm ci --no-audit --no-fund; then
  echo "[deps] npm ci failed, trying npm install" >&2
  CI=true npm install --no-audit --no-fund || { echo "[deps] FATAL: could not install deps" >&2; exit 1; }
fi

# ffmpeg-static occasionally skips its binary postinstall on constrained runners.
if [ ! -f node_modules/ffmpeg-static/ffmpeg ]; then
  echo "[deps] ffmpeg binary missing, rebuilding ffmpeg-static"
  (cd node_modules/ffmpeg-static && node install.js) || true
fi

chmod +x node_modules/ffmpeg-static/ffmpeg 2>/dev/null || true
mkdir -p node_modules
echo "$WANT" > "$STAMP"
echo "[deps] ready"
