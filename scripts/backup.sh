#!/usr/bin/env bash
# Dump the compose database, then prove the dump restores before keeping it.
# Usage: scripts/backup.sh /secure/folder [compose project name]
set -euo pipefail
umask 077
folder="${1:?Give a folder outside the repository}"
project="${2:-backend}"
root="$(cd "$(dirname "$0")/.." && pwd)"
folder="$(realpath -m "$folder")"
[[ "$folder/" != "$root/"* ]] || { echo "Backups hold personal data. Keep them outside the repository."; exit 2; }
mkdir -p "$folder"
db="$(docker ps -q --filter "label=com.docker.compose.project=$project" --filter label=com.docker.compose.service=postgres)"
[[ -n "$db" ]] || { echo "No running database for project $project"; exit 2; }
run() { docker exec -i "$db" "$@"; }
count() { run psql -U probash -d "$1" -Atc "SELECT (SELECT count(*) FROM accounts)||' '||(SELECT count(*) FROM cases)"; }
file="$folder/probash-$(date -u +%Y%m%dT%H%M%SZ).dump"
check="restore_check_$$"
trap 'run dropdb -U probash --if-exists "$check" >/dev/null; rm -f "$file.part"' EXIT
run pg_dump -U probash -Fc probash > "$file.part"
run createdb -U probash "$check"
run pg_restore --exit-on-error -U probash -d "$check" < "$file.part"
restored="$(count "$check")"
mv "$file.part" "$file"
echo "Saved $file. Accounts and cases restored: $restored (live now: $(count probash))"
