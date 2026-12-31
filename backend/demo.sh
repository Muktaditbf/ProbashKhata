#!/bin/sh
# One-container public demo: PostgreSQL and the app together. Data lasts until the container restarts.
# A real service uses compose.yaml or a managed PostgreSQL instead.
set -eu
export PK_ORIGIN="${PK_ORIGIN:-${RENDER_EXTERNAL_URL:-}}"
secret() { python -c 'import secrets; print(secrets.token_hex(32))'; }
owner=$(secret)
export PK_APP_PASSWORD=$(secret) PGDATA=/tmp/pgdata
export PK_REPORT_KEY="${PK_REPORT_KEY:-$(secret)}"
umask 077
echo "$owner" > /tmp/pgowner
initdb -U probash -A scram-sha-256 --pwfile=/tmp/pgowner -E UTF8 --locale=C >/dev/null
rm /tmp/pgowner
pg_ctl -w -s -l /tmp/pg.log -o "-c listen_addresses= -c unix_socket_directories=/tmp -c shared_buffers=64MB" start
export PK_DATABASE_URL="postgresql://probash:$owner@/postgres?host=/tmp"
python -m backend.provision
unset owner
export PK_DATABASE_URL="postgresql://pk_runtime:$PK_APP_PASSWORD@/postgres?host=/tmp"
unset PK_APP_PASSWORD
python -m backend.demo_accounts
python -m backend.demo_accounts --watch &
exec python -m uvicorn backend.main:app --host 0.0.0.0 --port "${PORT:-7860}" --limit-concurrency 64 --no-access-log
