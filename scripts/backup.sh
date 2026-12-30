#!/usr/bin/env bash
set -euo pipefail
umask 077
root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"
destination="${1:-backups/$(date -u +%Y%m%dT%H%M%SZ)}"
mkdir -p "$destination"
compose=(docker compose --env-file .env.production -p mt-luxe -f compose.production.yaml)
"${compose[@]}" exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB"' > "$destination/database.sql"
"${compose[@]}" exec -T backend tar -czf - -C /app/media . > "$destination/media.tar.gz"
echo "Database and uploaded images saved to $destination."
