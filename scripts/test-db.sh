#!/bin/bash
# Spins up a throwaway local PostgreSQL, applies the Supabase stub + all migrations, runs SQL tests.
# Requires PostgreSQL 15+ binaries (PGBIN) and being able to run as a non-root postgres user.
set -euo pipefail
PGBIN=${PGBIN:-/usr/lib/postgresql/16/bin}
DIR=$(cd "$(dirname "$0")/.." && pwd)
D=${PGDATA_TMP:-/tmp/arhat-pg}; PORT=${PGPORT_TMP:-5433}
rm -rf "$D"; mkdir -p "$D"; chown postgres "$D" 2>/dev/null || true
as_pg() { if [ "$(id -u)" = 0 ]; then su postgres -c "$*"; else bash -c "$*"; fi; }
as_pg "$PGBIN/initdb -D $D/data >/dev/null"
as_pg "$PGBIN/pg_ctl -D $D/data -o '-k $D -p $PORT' -l $D/log -w start >/dev/null"
trap 'as_pg "$PGBIN/pg_ctl -D $D/data -m immediate stop >/dev/null"' EXIT
P="$PGBIN/psql -h $D -p $PORT -v ON_ERROR_STOP=1 -q"
as_pg "$P -d postgres -c 'create database t'"
for f in "$DIR"/supabase/tests/00_supabase_stub.sql "$DIR"/supabase/migrations/*.sql "$DIR"/supabase/tests/0[1-9]_*.sql; do
  echo "== $(basename "$f")"; as_pg "$P -d t -f $f"
done
