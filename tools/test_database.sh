#!/usr/bin/env bash
# Applies the migrations to a throwaway local Postgres and runs every supabase/tests/*_test.sql.
# Needs a local Postgres server (version 15 or newer). Nothing here touches a real Supabase project.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BIN="${PG_BIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}"
DATA="$(mktemp -d /tmp/aisalesman-pg.XXXXXX)"
PORT="${PG_TEST_PORT:-54329}"
RUN=""
if [ "$(id -u)" = "0" ]; then RUN="su postgres -c"; chown postgres "$DATA"; fi
run() { if [ -n "$RUN" ]; then $RUN "$*"; else bash -c "$*"; fi; }

cleanup() { run "$BIN/pg_ctl -D $DATA -m immediate stop" >/dev/null 2>&1 || true; rm -rf "$DATA"; }
trap cleanup EXIT

run "$BIN/initdb -D $DATA -U postgres --auth=trust" >/dev/null
run "$BIN/pg_ctl -D $DATA -o '-p $PORT -c listen_addresses=127.0.0.1 -k $DATA' -w start" >/dev/null
PSQL="psql -X -q -h 127.0.0.1 -p $PORT -U postgres -d postgres -v ON_ERROR_STOP=1"

$PSQL -f "$ROOT/supabase/tests/local_stub.sql"
for file in "$ROOT"/supabase/migrations/*.sql; do $PSQL -f "$file"; done
$PSQL -f "$ROOT/supabase/tests/helpers.sql"

# Show one line per check; keep any error visible; fail the script when a check fails.
LOG="$DATA/test.log"
STATUS=0
for file in "$ROOT"/supabase/tests/*_test.sql; do
  echo "== $(basename "$file")"
  $PSQL -f "$file" >"$LOG.one" 2>&1 || STATUS=$?
  sed -e 's/^psql:[^ ]* NOTICE:  //' "$LOG.one" | grep -E '^(PASS|ALL)|ERROR|FAIL' || true
  cat "$LOG.one" >>"$LOG"
done
echo "$(grep -c 'PASS:' "$LOG") checks passed"
exit $STATUS
