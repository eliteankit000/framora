#!/usr/bin/env bash
# Self-healing launcher for the VISTOON preview.
#
# Handles every failure mode that makes the preview read as "expired":
#   1. dependency tree missing      -> ensure-deps.sh
#   2. stale process holding :3000  -> kill it before binding
#   3. database corrupt             -> stop without deleting it
#   4. process crash / OOM          -> supervisor restarts it
#
# Stop it with:  touch .stop-preview   (or Ctrl-C)
set -uo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.." || exit 1

if [ "${NODE_ENV:-}" = production ]; then
  printf '%s [boot] production startup blocked pending security remediation\n' "$(date -u +%H:%M:%S)" >&2
  exit 1
fi
export NODE_ENV="${NODE_ENV:-development}"

LOG="data/boot.log"
mkdir -p data storage/assets storage/outputs storage/storyboards storage/styles storage/cache
: > "$LOG"
exec > >(tee -a "$LOG") 2>&1

say() { printf '%s [boot] %s\n' "$(date -u +%H:%M:%S)" "$*"; }

# True when nothing is listening on the port (we can bind it ourselves).
port_free() {
  node -e "
    const net = require('net');
    const s = net.createServer();
    s.once('error', () => process.exit(1));
    s.once('listening', () => s.close(() => process.exit(0)));
    s.listen(Number(process.argv[1]), '0.0.0.0');
  " "$1" 2>/dev/null
}

# A SIGKILLed server leaves its tsx *child* holding the listening sockets, so
# killing "server/index.ts" is not enough: the child inherits the fds and keeps
# :24678 (sometimes :3000) bound. Find whatever actually owns the port instead
# of guessing from process names.
kill_port_holders() {
  local pid cmd repo_dir
  repo_dir="$(pwd)"
  for pid in $(python3 scripts/port-pids.py 3000 24678 2>/dev/null); do
    [ "$pid" = "$$" ] && continue
    cmd="$(ps -p "$pid" -o args= 2>/dev/null || true)"
    case "$cmd" in
      *server/index.ts*|*server/dev.ts*|*vite*|*"$repo_dir"*)
        say "terminating FRAMORA port holder $pid"
        kill -TERM "$pid" 2>/dev/null || true
        ;;
      *)
        say "refusing to terminate unrelated process $pid ($cmd)"
        return 1
        ;;
    esac
  done
}

wait_ports_free() {
  local i
  for i in $(seq 1 10); do
    port_free 3000 && port_free 24678 && return 0
    sleep 0.3
  done
  kill_port_holders
  for i in $(seq 1 20); do
    port_free 3000 && port_free 24678 && return 0
    sleep 0.3
  done
  say "WARNING: ports still busy; launching anyway"
}

say "starting (pid $$)"

# -- 1. dependencies ---------------------------------------------------------
bash scripts/ensure-deps.sh || { say "deps failed, exiting"; exit 1; }

# -- 2. free the port -------------------------------------------------------
# Only kill processes that look like this app; never blanket-kill node.
for pid in $(ps -eo pid,args | grep -F "server/index.ts" | grep -v grep | awk '{print $1}'); do
  if [ "$pid" != "$$" ]; then
    say "killing stale VISTOON process $pid"
    kill -9 "$pid" 2>/dev/null || true
  fi
done
kill_port_holders
wait_ports_free

# -- 3. database ------------------------------------------------------------
# Never delete, recreate or reseed user data on failed integrity checks.
if [ -f data/vistoon.db ]; then
  if ! node -e "process.exit(require('better-sqlite3')('data/vistoon.db',{readonly:true}).pragma('integrity_check',{simple:true})==='ok'?0:1)" 2>/dev/null; then
    say "database integrity check failed; stopped without modifying data"
    exit 1
  fi
  say "database ok"
else
  say "no database found; starting with an empty database (no demo accounts)"
fi

# -- 4. supervise -----------------------------------------------------------
rm -f .stop-preview
ATTEMPTS=0
while :; do
  if [ -f .stop-preview ]; then say "stop file present, exiting"; exit 0; fi

  wait_ports_free
  say "launching server"
  npx tsx server/index.ts
  CODE=$?

  [ -f .stop-preview ] && { say "stopped cleanly"; exit 0; }

  # Dependency loss is the one failure a plain restart cannot fix.
  if [ ! -d node_modules/express ]; then
    say "dependency tree disappeared, repairing"
    bash scripts/ensure-deps.sh
  fi

  ATTEMPTS=$((ATTEMPTS + 1))
  BACKOFF=$(( ATTEMPTS < 5 ? 2 : (ATTEMPTS < 10 ? 5 : 15) ))
  say "server exited (code $CODE), restart #$ATTEMPTS in ${BACKOFF}s"
  sleep "$BACKOFF"
done
