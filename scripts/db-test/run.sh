#!/usr/bin/env bash
# Runs the migrations and pgTAP tests on a throwaway local Postgres, without Docker.
# Needs Postgres (initdb, pg_ctl) and pgTAP (pg_prove plus the extension) installed.
# With Docker, `npx supabase test db` runs the same tests against the real stack.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
PGBIN="${PGBIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}"
WORK="$(mktemp -d)"; PORT="${PGPORT_TEST:-54329}"
RUN_AS=(); [ "$(id -u)" = 0 ] && { chown -R postgres "$WORK"; RUN_AS=(runuser -u postgres --); }

cleanup() { "${RUN_AS[@]}" "$PGBIN/pg_ctl" -D "$WORK/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$WORK"; }
trap cleanup EXIT

"${RUN_AS[@]}" "$PGBIN/initdb" -D "$WORK/data" -U postgres -A trust >/dev/null
"${RUN_AS[@]}" "$PGBIN/pg_ctl" -D "$WORK/data" -o "-p $PORT -k $WORK -c listen_addresses=''" -l "$WORK/log" -w start >/dev/null

PSQL=(psql -h "$WORK" -p "$PORT" -U postgres -d postgres -v ON_ERROR_STOP=1 -q)
"${PSQL[@]}" -f "$ROOT/scripts/db-test/supabase-shim.sql"
for f in "$ROOT"/supabase/migrations/*.sql; do
  echo "migrate: $(basename "$f")"; "${PSQL[@]}" -f "$f"
done
pg_prove -h "$WORK" -p "$PORT" -U postgres -d postgres "$ROOT"/supabase/tests/database/*.sql
