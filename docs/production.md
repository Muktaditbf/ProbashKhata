# ProbashKhata deployment candidate

## Local verification

Use Python 3.12, Tesseract 5, Node 22.12+ and npm. From the repository root run the following on a workstation with package access. The setup script installs locked dependencies, builds the production frontend, runs Python tests and downloads verified Bengali and English OCR language packs. The default location for local cases is under the current user's home directory.

```sh
python3 scripts/setup.py
npm --prefix frontend test
.venv/bin/python -m unittest discover -s backend/tests -v
.venv/bin/python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

Visit http://127.0.0.1:8000/ and /docs. Test accounts are optional. Use a temporary PK_SQLITE path and synthetic data for end-to-end checks. In a separate environment with Playwright and its Chromium browser, run `python frontend/tests/accounts.py`, `python frontend/tests/ui_check.py` and `python scripts/smoke.py` against this local server. The accounts journey creates and deletes its own test account.

## Staging with PostgreSQL

Set PK_ORIGIN to the public HTTPS origin, without a trailing slash, and PK_DB_PASSWORD to a long random alphanumeric value via a secrets manager. Keep both variables available across restarts. The compose configuration creates a dedicated volume. Never point the test environment at real records.

```sh
docker compose -f backend/compose.yaml config --quiet
docker compose -f backend/compose.yaml up --build -d
docker compose -f backend/compose.yaml ps
```

The app binds to loopback on the host. Terminate TLS at a reverse proxy and forward the exact public Host. Accept only the configured host. Redirect HTTP to HTTPS. Set request limits for JSON (512 KiB) and uploads (5 MiB), preserve Content-Length on JSON requests and limit concurrent uploads. Use trusted proxy addresses only for forwarded client IPs. Verify client IP handling before enabling signups or many visitors may share the same auth rate limit. GET /healthz checks database connectivity. Run it with the configured Host.

For managed PostgreSQL install backend/requirements-postgres.txt, enable PK_ENV=production, supply PK_ORIGIN and set PK_DATABASE_URL to a PostgreSQL URL with certificate validation. No production fallback to SQLite. Startup applies numbered SQL migrations in a transaction. Use a dedicated database and a role scoped to this app. The bundled Compose database owner is suitable for isolated staging only.

## Release gates

- Verify both database engines, including simultaneous writes from two tabs, password changes, owner separation, deletion and restore. Run the account flow through HTTPS. Confirm Secure and HttpOnly cookies, session expiry, cross-origin denial, proxy limits and no sensitive log fields.
- Back up PostgreSQL with encrypted storage before every rollout. Restore the backup to a fresh database and compare synthetic records. Keep the previous image and database snapshot together. Stop writes and verify a restore before directing traffic to a rollback. Never remove a live volume during rollback.
- Establish retention and deletion policy before accepting personal data. Saved JSON contains readable case text and payment records. Require encrypted volumes, encrypted backups and access controls. No self-service account recovery exists. Browser dictation may use an external service.
- Verify document limits and malformed file handling. The parser runs separately with a timeout, restricted environment and Linux resource limits. It shares the app OS identity. Require a security review and additional OS isolation before accepting public uploads. Review dependency advisories and pin approved container image digests.
- Confirm actual registry coverage and update dates, Bengali OCR and speech, screen-reader behavior, small devices and paper output. The current job reference covers two rows, one dated agency and a synthetic demo. No live verification, unrestricted translation, receipt OCR or automatic complaint filing.
