#!/bin/sh
# Database dump + uploaded photos into deploy/backups: once at start, then daily at 03:30 (Tashkent).
# Old files are removed after KEEP_DAYS. Restore: see deploy/README.md.
set -u
backup() {
  stamp=$(date +%Y-%m-%d_%H%M)
  if pg_dump --format=custom --file="/backups/db_$stamp.dump" &&
     tar -czf "/backups/uploads_$stamp.tar.gz" -C /uploads .; then
    find /backups -name 'db_*.dump' -mtime +"$KEEP_DAYS" -delete
    find /backups -name 'uploads_*.tar.gz' -mtime +"$KEEP_DAYS" -delete
    echo "backup $stamp done ($(du -sh /backups | cut -f1) in total)"
  else
    echo "backup $stamp FAILED"
  fi
}
backup
last=$(date +%F)
while true; do
  sleep 60
  if [ "$(date +%H%M)" = "0330" ] && [ "$(date +%F)" != "$last" ]; then
    backup
    last=$(date +%F)
  fi
done
