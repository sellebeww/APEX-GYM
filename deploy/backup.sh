#!/usr/bin/env bash
# Backs up the database and uploaded photos, verifies the copy, and keeps 14 days.
# Usage: DATABASE_PATH=... UPLOAD_DIR=... backup.sh <backup-folder>
set -euo pipefail
umask 077
dest=${1:?folder backup wajib diisi}
[ -f "${DATABASE_PATH:?}" ] || { echo "Database tidak ditemukan: $DATABASE_PATH" >&2; exit 1; }
mkdir -p "$dest"
name=apex-$(date +%Y%m%d-%H%M%S)
work=$(mktemp -d "$dest/.partial-XXXXXX")
trap 'rm -rf "$work"' EXIT

sqlite3 "$DATABASE_PATH" ".timeout 10000" ".backup '$work/apex.db'"
[ "$(sqlite3 "$work/apex.db" 'PRAGMA integrity_check')" = ok ] || { echo 'Backup database rusak' >&2; exit 1; }
mkdir "$work/uploads"
if [ -d "${UPLOAD_DIR:?}" ]; then cp -R "$UPLOAD_DIR/." "$work/uploads/"; fi
tar -czf "$work/$name.tar.gz" -C "$work" apex.db uploads
mv "$work/$name.tar.gz" "$dest/"
find "$dest" -maxdepth 1 -name 'apex-*.tar.gz' -mtime +14 -delete
echo "Backup: $dest/$name.tar.gz"
