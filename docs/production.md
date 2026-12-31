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

Voice and AI reading are optional. Set GEMINI_API_KEY in the server's private environment to turn it on, never in the repository or the frontend. Each address may send 15 recordings and 60 read-aloud pieces in five minutes. When Gemini refuses, read-aloud falls back to the device voice.

Set PK_ORIGIN to the public HTTPS origin, without a trailing slash, and set independent PK_DB_PASSWORD and PK_APP_PASSWORD values via a secrets manager. Use different 32–128 character alphanumeric secrets. Keep all three variables available across restarts. The compose configuration creates a dedicated volume. Never point the test environment at real records.

```sh
docker compose -f backend/compose.yaml config --quiet
docker compose -f backend/compose.yaml up --build -d
docker compose -f backend/compose.yaml ps
```

The app binds to loopback on the host. Terminate TLS at a reverse proxy and forward the exact public Host. Accept only the configured host. Redirect HTTP to HTTPS. The service allows 12 document submissions and 20 authentication attempts per client IP per five minutes. Set request limits for JSON (512 KiB) and uploads (12 MiB), preserve Content-Length on JSON requests and limit concurrent uploads. Set PK_PROXY_IPS to the address the app sees for your proxy, never `*` on a directly reachable port. PK_DB_POOL sets the connections per app process, 8 by default. Verify client IP handling before enabling signups or many visitors may share the same auth rate limit. GET /healthz checks database connectivity. Run it with the configured Host.

For managed PostgreSQL install backend/requirements-postgres.txt, enable PK_ENV=production, supply PK_ORIGIN and set PK_DATABASE_URL to a PostgreSQL URL with certificate validation. No production fallback to SQLite. Use a dedicated database. Run the migration job with a separate owner connection. Compose runs backend.provision once before starting the app. The job applies numbered migrations, provisions pk_runtime and grants only schema usage, read access to migrations and the three destination tables, and read/write access to the six operational tables. The server checks its role and schema version before starting. Never supply the database owner URL to the web process. With hosted PostgreSQL, arrange equivalent grants with the database operator. Rehearse upgrades on a restored snapshot first.

The app fetches https://www.oep.gov.bd, https://raims.oep.gov.bd, https://probashi.gov.bd and its file store at objectstorage.ap-dcc-gazipur-1.oraclecloud15.com over HTTPS during checks, so allow outbound access. Test from the host, because those sites may refuse foreign addresses. Set PK_LIVE=0 to turn the live look off. The same switch controls the news search, which needs outbound access to www.bing.com and the newsrooms listed in backend/news.py.

User reports need PK_REPORT_KEY, a private random value of at least 32 characters. Without it reports stay off in production. Keep the same value across restarts and back it up apart from the database, because a new key makes the old reports unreadable. One client IP counts as one reporter, so PK_PROXY_IPS must be right or every visitor counts as one. To remove all reports about a number after a valid objection, delete the rows for its code from reports and report_links.

## Verification environments

Run the same ASGI API suite against PostgreSQL by installing backend/requirements-postgres.txt and setting PK_TEST_POSTGRES_URL to a disposable loopback database called pk_test. Each test creates a uniquely named schema and drops only that schema on cleanup. Use `python -m unittest backend.tests.test_api -v`. Leave the variable unset for local SQLite.

The manual workflow .github/workflows/production-checks.yml runs the two engines, browser checks and an isolated container rehearsal. scripts/check-stack.sh is limited to a GitHub-hosted runner. It uses generated credentials, verifies the restricted role, creates one synthetic case and restores the dump into a separate database before removing its disposable Compose project. It never deploys. Keep all release access separate.

## Reference data

Use `python -m backend.registry` on a networked maintenance machine. It reads the official RAIMS directory, retains only licence number, agency name, status and validity, and writes an ignored candidate file. It fails on duplicate IDs, unusual values, unexpected redirects and significant record loss. Compare counts, changed statuses and expiry dates against the source. Replace backend/agencies.json only after review. Update the dated coverage figures in README, features.md and docs/index.html when adopting a new snapshot. The service loads the reviewed file on startup. It marks a snapshot older than 30 days for recheck.

Job rows live in backend/permissions.json. Type each row from the rendered page, because extracted Bengali text is unreliable, and copy the pay label exactly. Skip any letter that names workers or shows passport numbers. The server refuses to start on a malformed row. Review job permission PDFs independently. Source links and dated scope are in /docs. Do not copy a fee limit between memos or interpret the amount beside a job as confirmed monthly basic pay. No live government connection is made during checks.

### Destination data

The [destination data notes](destinations.md) explain source selection, stored units, uncertainty and versioning. Local startup and the owner migration job install the reviewed edition from backend/destinations.json. Verify GET /api/destinations for that edition after an upgrade. Keep the migration job and runtime on the same image.

## Release gates

- Verify both database engines, including simultaneous writes from two tabs, password changes, owner separation, deletion and restore. Run the account flow through HTTPS. Confirm Secure and HttpOnly cookies, session expiry, cross-origin denial, proxy limits and no sensitive log fields.
- Run `scripts/backup.sh /secure/folder` for the compose database. It keeps a dump only after a test restore. Back up PostgreSQL with encrypted storage before every rollout. Restore the backup to a fresh database and compare synthetic records. Keep the previous image and database snapshot together. Stop writes and verify a restore before directing traffic to a rollback. Never remove a live volume during rollback.
- Establish retention and deletion policy before accepting personal data. Saved JSON contains readable case text and payment records. Require encrypted volumes, encrypted backups and access controls. No self-service account recovery exists. Browser dictation may use an external service.
- Verify document limits and malformed file handling. The parser runs separately with a timeout, restricted environment and Linux resource limits. It shares the app OS identity. Require a security review and additional OS isolation before accepting public uploads. Review dependency advisories and pin approved container image digests.
- Confirm actual registry coverage and update dates, Bengali OCR and speech, screen-reader behavior, small devices and paper output. The current job reference covers 50 rows, 21 permissions and a synthetic demo. Verify the latest public listing before relying on the stored snapshot. No live verification, unrestricted translation or automatic complaint filing.
