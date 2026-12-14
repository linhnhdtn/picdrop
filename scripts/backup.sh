#!/usr/bin/env bash
# Daily backup: Postgres dump (keeps the last $KEEP) + mirror of the image bucket.
# Cron example (02:30 every day):
#   30 2 * * * cd /opt/picdrop && bash scripts/backup.sh >> backups/backup.log 2>&1
set -euo pipefail
cd "$(dirname "$0")/.."

BACKUP_DIR="${BACKUP_DIR:-./backups}"
KEEP="${KEEP:-14}"
stamp="$(date +%Y%m%d-%H%M%S)"
mkdir -p "$BACKUP_DIR/db" "$BACKUP_DIR/objects"
BACKUP_DIR="$(realpath "$BACKUP_DIR")"

echo "[$stamp] dumping database"
docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' \
  > "$BACKUP_DIR/db/picdrop-$stamp.dump.part"
mv "$BACKUP_DIR/db/picdrop-$stamp.dump.part" "$BACKUP_DIR/db/picdrop-$stamp.dump"

echo "[$stamp] mirroring bucket"
# Objects are UUID-named and never overwritten: mirror without --remove, so older dumps
# still find their files after a purge.
docker compose run --rm --no-deps -T \
  --user "$(id -u):$(id -g)" -e MC_CONFIG_DIR=/tmp/.mc \
  -v "$BACKUP_DIR/objects:/backup" \
  --entrypoint sh minio-init -c \
  'mc alias set local http://minio:9000 "$S3_ACCESS_KEY" "$S3_SECRET_KEY" >/dev/null &&
   mc mirror --quiet --overwrite "local/$S3_BUCKET" /backup'

# Keep the newest $KEEP dumps.
ls -1t "$BACKUP_DIR"/db/picdrop-*.dump | tail -n +"$((KEEP + 1))" | xargs -r rm --
echo "[$stamp] done: $(ls "$BACKUP_DIR"/db | wc -l) dump(s), $(find "$BACKUP_DIR/objects" -type f | wc -l) object(s)"
