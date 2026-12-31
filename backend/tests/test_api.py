"""Exercise real ASGI request parsing, middleware, cookies and durable SQL transactions."""

import asyncio
import json
import os
from pathlib import Path
import secrets
from urllib.parse import urlsplit, urlencode
from tempfile import TemporaryDirectory
from unittest import IsolatedAsyncioTestCase
from unittest.mock import patch

from backend.main import app
from backend.database import Database
from backend.tests.test_documents import CONFIRMED, SLIP
from backend.tests.test_finance import plan


async def call(method, path, data=None, cookie="", **extra):
    path, _, query = path.partition("?")
    raw = data if isinstance(data, bytes) else json.dumps(data,default=str).encode() if data is not None else b""
    headers = {"host": "localhost", "x-pk-user": "one", "x-pk": "1", "cookie": cookie,
               "content-length": str(len(raw)), "content-type": "application/json", **extra}
    scope = dict(type="http", asgi={"version": "3.0", "spec_version": "2.4"},
                 http_version="1.1", method=method, path=path, raw_path=path.encode(),
                 query_string=query.encode(), scheme="http", client=("127.0.0.1", 1234),
                 server=("localhost", 80), root_path="",
                 headers=[(k.encode(), v.encode()) for k, v in headers.items()])
    messages = []
    sent = False

    async def receive():
        nonlocal sent
        if sent:
            await asyncio.Event().wait()
        sent = True
        return {"type": "http.request", "body": raw, "more_body": False}

    async def send(message):
        messages.append(message)

    await asyncio.wait_for(app(scope, receive, send), 10)
    start = messages[0]
    headers = dict(start["headers"])
    body = b"".join(m["body"] for m in messages[1:])
    return start["status"], json.loads(body), headers.get(b"set-cookie", b"").decode()


class API(IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        url = os.environ.get("PK_TEST_POSTGRES_URL", "")
        if url:
            import psycopg
            from psycopg import sql
            parts = urlsplit(url)
            if (parts.hostname not in {"localhost", "127.0.0.1"}
                    or parts.path != "/pk_test" or parts.query or parts.fragment):
                raise ValueError("Use a dedicated loopback pk_test database")
            schema = "test_" + secrets.token_hex(12)
            conn = self.enterContext(psycopg.connect(url, autocommit=True))
            conn.execute(sql.SQL("CREATE SCHEMA {}").format(sql.Identifier(schema)))
            self.addCleanup(conn.execute, sql.SQL("DROP SCHEMA {} CASCADE").format(sql.Identifier(schema)))
            url += "?" + urlencode({"options": "-csearch_path=" + schema})
        self.enterContext(patch.dict(os.environ, {
            "PK_ENV": "local", "PK_DATABASE_URL": url, "PK_ORIGIN": "",
            "PK_SQLITE": str(Path(temp.name) / "test.sqlite3"),
        }))
        if os.environ.get("PK_TEST_POLL"):
            # Restricted runners may prevent asyncio thread wakeups through sockets.
            loop = asyncio.get_running_loop()
            def poll():
                loop.call_later(0.005, poll)
            poll()
        await self.enterAsyncContext(app.router.lifespan_context(app))
        self.creds = dict(username="One", password="synthetic-only-123")

    async def register(self, name="One"):
        status, result, cookie = await call("POST", "/api/auth/register", {**self.creds, "username": name})
        self.assertEqual((status, result), (201, {"username": name.lower()}))
        self.assertIn("HttpOnly", cookie)
        self.assertIn("SameSite=strict", cookie)
        return cookie.split(";")[0]

    async def test_case_isolation_and_revision(self):
        a, b = await self.register(), await self.register("two")
        case = dict(title="কাজ", offer="Basic USD 300/month", draft="My draft",
                    payments=[dict(amount=900, receipt=True, title="Medical", include=False)])
        self.assertEqual((await call("POST", "/api/cases", case, b))[0], 409)
        status, saved, _ = await call("POST", "/api/cases", case, a)
        self.assertEqual(status, 201)
        path = "/api/cases/" + saved["id"]
        app.state.db = Database.configured()
        app.state.db.migrate()
        self.assertEqual((await call("GET", path, cookie=a))[1]["data"]["payments"], case["payments"])
        self.assertEqual((await call("GET", "/api/cases", cookie=b))[1], [])
        for method in ("GET", "PUT", "DELETE"):
            self.assertEqual((await call(method, path + "?revision=1", case, b))[0], 404)
        update = path + "?revision=1"
        self.assertEqual((await call("PUT", update, dict(case, title="edit"), a))[1]["revision"], 2)
        self.assertEqual((await call("PUT", update, case, a))[0], 409)
        self.assertEqual((await call("DELETE", update, cookie=a))[0], 409)
        self.assertEqual((await call("DELETE", path + "?revision=2", cookie=a))[0], 200)
        self.assertEqual((await call("GET", path, cookie=a))[0], 404)

    async def test_sessions(self):
        cookie = await self.register()
        self.assertEqual((await call("POST", "/api/auth/register", self.creds))[0], 409)
        self.assertEqual((await call("GET", "/api/cases"))[0], 401)
        self.assertEqual((await call("POST", "/api/auth/logout", cookie=cookie))[0], 200)
        self.assertEqual((await call("GET", "/api/auth/me", cookie=cookie))[0], 401)
        status, _, new = await call("POST", "/api/auth/login", self.creds)
        self.assertEqual(status, 200)
        token = new.split(";")[0]
        self.assertNotEqual(token, cookie)
        with app.state.db.transaction(write=True) as sql:
            self.assertNotIn(self.creds["password"], sql("SELECT password_hash FROM accounts").fetchone()[0])
            self.assertNotEqual(token.split("=")[1], sql("SELECT digest FROM sessions").fetchone()[0])
            sql("UPDATE sessions SET expires=0")
        self.assertEqual((await call("GET", "/api/auth/me", cookie=token))[0], 401)

    async def test_password_rotation_and_erasure(self):
        token = await self.register()
        await call("POST", "/api/cases", {"title": "Private"}, token)
        change = dict(password=self.creds["password"], new_password="changed-synthetic-password")
        self.assertEqual((await call("POST", "/api/auth/password", change, token))[0], 200)
        self.assertEqual((await call("GET", "/api/auth/me", cookie=token))[0], 401)
        self.assertEqual((await call("POST", "/api/auth/login", self.creds))[0], 401)
        new = dict(self.creds, password=change["new_password"])
        token = (await call("POST", "/api/auth/login", new))[2].split(";")[0]
        self.assertEqual((await call("DELETE", "/api/auth/account",
                                     {"password": new["password"]}, token))[0], 200)
        with app.state.db.transaction() as sql:
            for table in ("sessions", "accounts", "cases"):
                self.assertFalse(sql("SELECT * FROM " + table).fetchall())

    async def test_guards(self):
        post = ("POST", "/api/auth/register", self.creds)
        for extra in [{"x-pk": ""}, {"sec-fetch-site": "cross-site"}]:
            self.assertEqual((await call(*post, **extra))[0], 403)
        invalid = dict(self.creds, password="secret")
        status, body, _ = await call("POST", "/api/auth/login", invalid)
        self.assertEqual(status, 422)
        self.assertNotIn("secret", str(body))
        self.assertEqual((await call(*post, **{"content-length": "600000"}))[0], 413)
        with patch.dict(os.environ, PK_ENV="production", PK_DATABASE_URL=""):
            with self.assertRaises(RuntimeError):
                Database.configured()
        with patch("backend.accounts.encode", return_value="fake"):
            for _ in range(20):
                await call("POST", "/api/auth/login", self.creds)
            self.assertEqual((await call(*post))[0], 429)

    async def test_calculators_and_upload(self):
        self.assertEqual((await call("GET", "/healthz"))[0], 200)
        data = dict(pages=SLIP, check=CONFIRMED)
        self.assertEqual((await call("POST", "/api/payslip", data))[1]["comparison"]["change"], -20)
        self.assertIsNone((await call("POST", "/api/payslip", {"pages": SLIP}))[1]["comparison"])
        self.assertEqual((await call("POST", "/api/read", b"bad"))[0], 422)
        result = await call("POST", "/api/budget/schedule", plan(interest=500, fee=50))
        self.assertEqual(result[1]["balance"], -133200)
        self.assertEqual((await call("POST", "/api/budget/schedule", plan(borrowed=1)))[0], 422)

    async def test_production_origins(self):
        app.state.origin = "https://service.example"
        post = ("POST", "/api/auth/register", self.creds)
        with patch.dict(os.environ, PK_ENV="production"):
            self.assertEqual((await call(*post))[0], 400)
            bad = await call(*post, host="service.example", origin="https://other.example")
            self.assertEqual(bad[0], 403)
            ok = await call(*post, host="service.example", origin=app.state.origin)
            self.assertEqual(ok[0], 201)
            self.assertIn("__Host-pk=", ok[2])
            self.assertIn("Secure", ok[2])

    async def test_private_input_is_not_saved_as_a_side_effect(self):
        request = {"offer": "basic USD 300/month", "contract": "Free food"}
        self.assertEqual((await call("POST", "/api/check", request))[0], 200)
        with app.state.db.transaction() as sql:
            self.assertEqual(sql("SELECT count(*) FROM cases").fetchone()[0], 0)

    async def test_concurrent_update_keeps_one_version(self):
        token = await self.register()
        _, saved, _ = await call("POST", "/api/cases", {"title": "Original"}, token)
        path = "/api/cases/" + saved["id"]
        results = await asyncio.gather(*[
            call("PUT", path+"?revision=1", {"title": title}, token) for title in ("A", "B")
        ])
        self.assertEqual(sorted(r[0] for r in results), [200, 409])
        self.assertEqual((await call("GET", path, cookie=token))[1]["revision"], 2)

    async def test_database_outage_is_a_clean_503(self):
        from backend.main import DatabaseDown
        with patch.object(app.state.db, "transaction", side_effect=DatabaseDown("host=private")):
            with self.assertLogs("uvicorn.error", "ERROR") as log:
                status, body, _ = await call("GET", "/healthz")
        self.assertEqual((status, body), (503, {"detail": "unavailable"}))
        self.assertNotIn("private", str(log.output))

    async def test_receipt_does_not_create_payment(self):
        status, result, _ = await call("POST", "/api/receipt", {"pages": ["Paid: BDT 500"]})
        self.assertEqual(status, 200)
        self.assertEqual(result["fields"]["amount"]["value"], "500.0")
        with app.state.db.transaction() as sql:
            self.assertEqual(sql("SELECT count(*) FROM cases").fetchone()[0], 0)

    async def test_bounded_upload_and_media_type(self):
        status, _, _ = await call("POST", "/api/check", {"offer": "sample"},
                                  **{"content-type":"text/plain"})
        self.assertEqual(status, 415)
        status, _, _ = await call("POST", "/api/read", b"z" * (12 * 1024**2 + 1))
        self.assertEqual(status, 413)
        with patch("backend.main.extract", return_value={"text": "synthetic"}):
            for _ in range(11):
                self.assertEqual((await call("POST", "/api/read", b"data"))[0], 200)
            self.assertEqual((await call("POST", "/api/read", b"data"))[0], 429)
        self.assertEqual((await call("POST", "/api/auth/register", self.creds))[0], 201)

    async def test_read_only_destination_guide_and_saved_currency(self):
        from backend.destinations import DATA
        status, data, _ = await call("GET", "/api/destinations")
        self.assertEqual((status, data), (200, DATA))
        self.assertEqual((await call("POST", "/api/destinations", {}))[0], 405)
        cookie = await self.register()
        for currency in ("USD","SAR","QAR","MYR","SGD","AED"):
            case = {"title": "synthetic", "income": "1000", "money": {"rate": "25"}}
            if currency != "USD":
                case["currency"] = currency
            status, saved, _ = await call("POST", "/api/cases", case, cookie)
            self.assertEqual(status, 201)
            response = (await call("GET", "/api/cases/"+saved["id"], cookie=cookie))[1]
            self.assertEqual(response["data"]["currency"], currency)

    async def test_reports_and_reading_limits(self):
        with patch.dict(os.environ, PK_LIVE="0", GEMINI_API_KEY=""):
            body = {"offer": "RL 1503 01700-000000", "reasons": ["no_job"]}
            status, found, _ = await call("POST", "/api/watch/report", body)
            self.assertEqual((status, [x["people"] for x in found["seen"]], found["level"]), (200, [1, 1], "some"))
            self.assertEqual((await call("POST", "/api/watch", {"offer": "x", "phone": "01700000000"}))[1]["seen"][0]["people"], 1)
            self.assertEqual((await call("POST", "/api/watch/undo", {"offer": body["offer"]}))[1]["seen"][0]["people"], 0)
            self.assertEqual((await call("POST", "/api/watch", {"offer": "x", "phone": "123"}))[0], 422)
            self.assertEqual((await call("POST", "/api/watch/report", {**body, "reasons": ["fraud"]}))[0], 422)
            self.assertEqual((await call("POST", "/api/watch/report", {**body, "offer": "Driver"}))[0], 422)
            self.assertEqual((await call("POST", "/api/assist", b"\xff\xd8\xff"))[0], 503)
            self.assertEqual((await call("POST", "/api/assist", b"GIF89a"))[0], 415)
            self.assertEqual((await call("POST", "/api/assist", b"%PDF broken"))[0], 422)
            with patch("backend.assist.LIMIT", 10):
                self.assertEqual((await call("POST", "/api/assist", b"\xff\xd8\xff" + b"x" * 20))[0], 413)
            with patch.dict(os.environ, PK_ENV="production", PK_REPORT_KEY=""):
                self.assertEqual((await call("POST", "/api/watch/report", body))[0], 503)
