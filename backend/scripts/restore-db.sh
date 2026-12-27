#!/usr/bin/env bash
# P11 (day 7): restore a backup made by .github/workflows/db-backup.yml (onyx-db-YYYYMMDD-HHMM.sql.gz)
# into a database — ALWAYS a test/staging database first, never production by accident.
#   ./scripts/restore-db.sh onyx-db-20270609-0217.sql.gz "postgresql://…/onyx_restore_test"
set -euo pipefail
FILE="${1:?usage: restore-db.sh <backup.sql.gz> <TARGET_DATABASE_URL>}"
TARGET="${2:?give the target database URL (a test database)}"
case "$TARGET" in *prod*|*production*) echo "Refusing: the target looks like production. Restore to a test database first."; exit 1;; esac
echo "Restoring $FILE → test database …"
gunzip -c "$FILE" | psql "$TARGET" --set ON_ERROR_STOP=1 -q
echo "Restore finished. Quick check:"
psql "$TARGET" -Atc "select 'projects', count(*) from \"Project\" union all select 'units', count(*) from \"Unit\" union all select 'leads', count(*) from \"Lead\";"
