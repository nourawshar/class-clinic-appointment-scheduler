#!/bin/sh
# Nightly database backup. Keeps 14 days, newest last.
# Install with the cron line in DEPLOY.md ("Backups").
set -e

APP_DIR=/opt/clinic
BACKUP_DIR=/opt/backups
mkdir -p "$BACKUP_DIR"

FILE="$BACKUP_DIR/clinic-$(date +%F-%H%M).sql.gz"
cd "$APP_DIR"
docker compose exec -T db pg_dump -U clinic clinic | gzip > "$FILE"

# A failed dump can leave a tiny file; keep only files over 1 KB.
find "$BACKUP_DIR" -name 'clinic-*.sql.gz' -size -1k -delete
find "$BACKUP_DIR" -name 'clinic-*.sql.gz' -mtime +14 -delete

echo "$(date -Is) backup written: $FILE ($(du -h "$FILE" | cut -f1))"
