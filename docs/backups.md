# P11 · Backups & restore test

## Layers
1. **Neon point-in-time restore** (first line) — Neon keeps history (plan dependent, 7 days on Launch). Neon console → Branches → Restore.
2. **Nightly pg_dump** outside Neon — `.github/workflows/db-backup.yml`, 02:17 PKT, gzip, kept 14 days as a private Actions artifact. Needs secret `PROD_DATABASE_URL`.
3. **Media** (renders, plans) — stored in the object storage bucket; versioning ON in the bucket settings.

## Restore test (do once a month, write the result below)
```bash
# 1. Download the latest artifact: Actions → "Daily database backup" → run → Artifacts
# 2. Make an empty Neon branch called restore-test, copy its URL into a shell variable (never paste in chat)
export TEST_DATABASE_URL='postgres://…restore-test…'
# 3. Restore and print row counts
bash backend/scripts/restore-db.sh onyx-db-YYYYMMDD-HHMM.sql.gz
```
`restore-db.sh` refuses any URL containing `prod`/`production`, restores, then prints counts of projects, units, leads, users. Compare with the admin Overview numbers, then delete the branch.

| Date | Backup file | Counts match? | Time taken | By |
|---|---|---|---|---|
| _first test after PROD_DATABASE_URL is set_ | | | | |

**RPO** (max data lost): 24 h from dump, minutes with Neon PITR. **RTO** (time to restore): target < 1 h.
