#!/usr/bin/env bash
# Restore a backup made by scripts/backup.sh.
#   bash scripts/restore.sh backups/db/picdrop-YYYYMMDD-HHMMSS.dump [target_db]
# target_db defaults to $POSTGRES_DB (the live database: stop the app first).
# Use another name (e.g. picdrop_restore_test) for the monthly restore drill.
set -euo pipefail
cd "$(dirname "$0")/.."

dump="${1:?usage: restore.sh <dump file> [target_db]}"
target="${2:-}"
BACKUP_DIR="$(realpath "${BACKUP_DIR:-./backups}")"

echo "restoring $dump into database ${target:-\$POSTGRES_DB}"
docker compose exec -T -e TARGET="$target" db sh -c '
  db="${TARGET:-$POSTGRES_DB}"
  psql -U "$POSTGRES_USER" -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname = '"'"'$db'"'"'" | grep -q 1 \
    || createdb -U "$POSTGRES_USER" "$db"
  pg_restore -U "$POSTGRES_USER" -d "$db" --clean --if-exists --no-owner' < "$dump"

if [ -z "$target" ]; then
  echo "restoring objects into the bucket"
  docker compose run --rm --no-deps -T -e MC_CONFIG_DIR=/tmp/.mc \
    -v "$BACKUP_DIR/objects:/backup:ro" \
    --entrypoint sh minio-init -c \
    'mc alias set local http://minio:9000 "$S3_ACCESS_KEY" "$S3_SECRET_KEY" >/dev/null &&
     mc mirror --quiet --overwrite /backup "local/$S3_BUCKET"'
fi
echo "done"
