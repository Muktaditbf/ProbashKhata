#!/usr/bin/env bash
# Only creates a disposable Compose project on an isolated CI runner.
set -euo pipefail
[[ "${GITHUB_ACTIONS:-}" == true && "${RUNNER_ENVIRONMENT:-}" == github-hosted ]] || {
  echo "Use the manual Production checks workflow on a GitHub-hosted runner."
  exit 2
}
export PK_DB_PASSWORD="$(openssl rand -hex 32)"
export PK_APP_PASSWORD="$(openssl rand -hex 32)"
export PK_ORIGIN=https://check.example
project="pkcheck-$(openssl rand -hex 10)"
stack() { docker compose -f backend/compose.yaml -p "$project" "$@"; }
pg() { stack exec -T postgres psql -v ON_ERROR_STOP=1 -U probash "$@"; }
stack config --quiet
trap 'stack down --volumes' EXIT
stack up --build --wait --wait-timeout 180 app
request() {
  curl -fsS -H 'Host: check.example' -H "Origin: $PK_ORIGIN" -H 'X-PK: 1' \
    -H 'Content-Type: application/json' "http://127.0.0.1:8000$1" "${@:2}"
}
request /healthz
session=$(request /api/auth/register --dump-header - --data '{"username":"testcheck","password":"synthetic-only-fixture"}' |
  awk 'tolower($1)=="set-cookie:" {split($2,a,";"); print a[1]}')
[[ "$session" == __Host-pk=* ]]
request /api/cases -H "Cookie: $session" -H 'X-PK-User: testcheck' --data '{"title":"RestoreCheck"}'
request /api/read --data-binary @shared/offer.png | grep -q '345'
stack exec -T postgres pg_dump -U probash -Fc probash > "$RUNNER_TEMP/check.dump"
pg -d postgres -c 'CREATE DATABASE restore_check'
stack exec -T postgres pg_restore --exit-on-error -U probash -d restore_check < "$RUNNER_TEMP/check.dump"
[[ "$(pg -d restore_check -Atc "SELECT count(*) FROM cases WHERE title='RestoreCheck'")" == 1 ]]
[[ "$(pg -d probash -Atc "SELECT has_schema_privilege('pk_runtime','public','CREATE')")" == f ]]
rm -f "$RUNNER_TEMP/check.dump"
