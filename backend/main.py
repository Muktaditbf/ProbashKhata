from contextlib import asynccontextmanager
from hashlib import sha256
import logging
import os
from pathlib import Path
from urllib.parse import urlsplit
from threading import BoundedSemaphore

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field, model_validator
from starlette.concurrency import run_in_threadpool

try:
    from psycopg import OperationalError as DatabaseDown
except ImportError:  # Local SQLite installs do not need the PostgreSQL driver.
    from sqlite3 import OperationalError as DatabaseDown

from .accounts import router, throttle
from .assist import router as assist
from .database import Database, production
from .destinations import catalogue
from .documents import DocumentError
from .reader import read_file
from .receipts import receipt
from .engine import Check, Budget, analyze, budget
from .evidence import Confirmation, compare_basic, findings, payslip
from .finance import FinancedBudget, project
from .live import router as live
from .news import router as news
from .voice import router as voice
from .watch import router as watch

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / "frontend" / "dist"
LIMIT = 12 * 1024 * 1024
UPLOADS = BoundedSemaphore(4)


@asynccontextmanager
async def lifespan(app):
    origin = os.environ.get("PK_ORIGIN", "")
    parts = urlsplit(origin)
    if production() and (
        parts.scheme != "https" or not parts.hostname or parts.username
        or origin != f"https://{parts.netloc}"
    ):
        raise RuntimeError("Set PK_ORIGIN to the public HTTPS origin without trailing slash")
    app.state.origin = origin
    app.state.db = Database.configured()
    try:
        await run_in_threadpool(app.state.db.verify_runtime if production() else app.state.db.migrate)
        await run_in_threadpool(app.state.db.open)
        yield
    finally:
        await run_in_threadpool(app.state.db.close)


app = FastAPI(title="ProbashKhata", docs_url=None, redoc_url=None, lifespan=lifespan)
app.include_router(router)
app.include_router(voice)
app.include_router(live)
app.include_router(watch)
app.include_router(news)
app.include_router(assist)


@app.exception_handler(RequestValidationError)
async def validation_error(request, exc):
    # FastAPI's default validation errors can contain supplied account and document data.
    return JSONResponse({"detail": "invalid_input"}, status_code=422)


@app.exception_handler(DatabaseDown)
async def database_down(request, exc):
    # The message can name the server or account, so only its type is logged.
    logging.getLogger("uvicorn.error").error("database unavailable: %s", type(exc).__name__)
    return JSONResponse({"detail": "unavailable"}, status_code=503, headers={"Retry-After": "5"})


@app.middleware("http")
async def secure(request: Request, call_next):
    headers = request.headers
    origin = request.app.state.origin
    path = request.url.path
    write = request.method in ("POST", "PUT", "DELETE", "PATCH")
    # Hosts probe the health path by internal address.
    if origin and path != "/healthz" and headers.get("host") != urlsplit(origin).netloc:
        return JSONResponse({"detail": "invalid_host"}, 400)
    if write:
        if headers.get("sec-fetch-site", "same-origin") != "same-origin" or (
            origin and headers.get("origin", origin) != origin
        ):
            return JSONResponse({"detail": "invalid_origin"}, 403)
        if path.startswith(("/api/auth/", "/api/cases")) and headers.get("x-pk") != "1":
            return JSONResponse({"detail": "request_header_required"}, 403)
        if path not in ("/api/read", "/api/voice/hear", "/api/assist"):
            length = headers.get("content-length", "0" if request.method == "DELETE" else "")
            if not length.isascii() or not length.isdigit() or len(length) > 10:
                return JSONResponse({"detail": "length_required"}, 411)
            if int(length) > 512 * 1024:
                return JSONResponse({"detail": "limit"}, 413)
            if int(length) and headers.get("content-type", "").split(";")[0].strip().lower() != "application/json":
                return JSONResponse({"detail": "json_required"}, 415)
    response = await call_next(request)
    response.headers.update({
        "Permissions-Policy": "camera=(), geolocation=(), microphone=(self)",
        "X-Content-Type-Options": "nosniff",
        # Built files carry a content hash in their name, so they never go stale.
        "Cache-Control": "public, max-age=31536000, immutable"
        if request.url.path.startswith("/assets/") and response.status_code in (200, 206, 304) else "no-store",
        "X-Frame-Options": "DENY",
        "Referrer-Policy": "no-referrer",
        "Content-Security-Policy": "default-src 'self'; img-src 'self' data: blob:; media-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
    })
    if production():
        response.headers["Strict-Transport-Security"] = "max-age=31536000"
    return response


@app.get("/healthz")
def health(request: Request):
    with request.app.state.db.transaction() as sql:
        sql("SELECT 1 FROM accounts LIMIT 1")
    return {"ok": True}


@app.get("/api/destinations")
def destinations(request: Request):
    return catalogue(request.app.state.db)


@app.post("/api/check")
def check(data: Check):
    return analyze(data)


@app.post("/api/budget")
def calculate(data: Budget):
    return budget(data)


@app.post("/api/budget/schedule")
def calculate_schedule(data: FinancedBudget):
    return project(data)


class DocumentText(BaseModel):
    pages: list[str] = Field(min_length=1, max_length=5)

    @model_validator(mode="after")
    def check_pages(self):
        if not 0 < sum(map(len, self.pages)) <= 16000:
            raise ValueError("invalid_pages")
        return self


class SlipRequest(DocumentText):
    check: Confirmation | None = None


@app.post("/api/receipt")
def review_receipt(data: DocumentText):
    return receipt(data.pages)


@app.post("/api/payslip")
def review_slip(data: SlipRequest):
    slip = payslip(data.pages)
    return {**slip, "comparison": compare_basic(slip, data.check) if data.check else None}


def extract(raw):
    try:
        pages, quality = read_file(raw)
        return {"text": "\n\n".join(pages), "pages": pages, "findings": findings(pages), "quality": quality,
                "digest": sha256(raw).hexdigest()}
    except DocumentError as error:
        raise HTTPException(error.status, error.detail) from error


@app.post("/api/read")
async def read(request: Request):
    if not UPLOADS.acquire(blocking=False):
        raise HTTPException(429, "busy")
    try:
        await run_in_threadpool(throttle, request.app.state.db, request, "upload", 12)
        buf = bytearray()
        async for chunk in request.stream():
            if len(buf) + len(chunk) > LIMIT:
                raise HTTPException(413, "limit")
            buf.extend(chunk)
        return await run_in_threadpool(extract, bytes(buf))
    finally:
        UPLOADS.release()


@app.get("/docs")
def documentation():
    return FileResponse(ROOT / "docs" / "index.html")


app.mount("/docs/img", StaticFiles(directory=str(ROOT / "docs" / "img"), check_dir=False), name="docs")
# Only public files are compressed. Private replies stay as they are.
app.mount("/", GZipMiddleware(StaticFiles(directory=str(WEB), html=True, check_dir=False), 1000), name="web")
