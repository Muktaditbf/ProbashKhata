from contextlib import asynccontextmanager
import os
from pathlib import Path
from urllib.parse import urlsplit

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field, model_validator
from starlette.concurrency import run_in_threadpool

from .accounts import router
from .database import Database, production
from .documents import DocumentError
from .reader import read_file
from .engine import Check, Budget, analyze, budget
from .evidence import Confirmation, compare_basic, findings, payslip
from .finance import FinancedBudget, project

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / "frontend" / "dist"
LIMIT = 5 * 1024 * 1024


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
    await run_in_threadpool(app.state.db.migrate)
    yield


app = FastAPI(title="ProbashKhata", docs_url=None, redoc_url=None, lifespan=lifespan)
app.include_router(router)


@app.exception_handler(RequestValidationError)
async def validation_error(request, exc):
    # FastAPI's default validation errors can contain supplied account and document data.
    return JSONResponse({"detail": "invalid_input"}, status_code=422)


@app.middleware("http")
async def secure(request: Request, call_next):
    headers = request.headers
    origin = request.app.state.origin
    path = request.url.path
    write = request.method in ("POST", "PUT", "DELETE", "PATCH")
    if origin and headers.get("host") != urlsplit(origin).netloc:
        return JSONResponse({"detail": "invalid_host"}, 400)
    if write:
        if headers.get("sec-fetch-site", "same-origin") != "same-origin" or (
            origin and headers.get("origin", origin) != origin
        ):
            return JSONResponse({"detail": "invalid_origin"}, 403)
        if path.startswith(("/api/auth/", "/api/cases")) and headers.get("x-pk") != "1":
            return JSONResponse({"detail": "request_header_required"}, 403)
        if path != "/api/read":
            length = headers.get("content-length", "")
            if not length.isdigit() or len(length) > 10:
                return JSONResponse({"detail": "length_required"}, 411)
            if int(length) > 512 * 1024:
                return JSONResponse({"detail": "limit"}, 413)
    response = await call_next(request)
    response.headers.update({
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "no-store",
        "X-Frame-Options": "DENY",
        "Referrer-Policy": "no-referrer",
        "Content-Security-Policy": "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
    })
    if production():
        response.headers["Strict-Transport-Security"] = "max-age=31536000"
    return response


@app.get("/healthz")
def health(request: Request):
    with request.app.state.db.transaction() as sql:
        sql("SELECT 1 FROM accounts LIMIT 1")
    return {"ok": True}


@app.post("/api/check")
def check(data: Check):
    return analyze(data)


@app.post("/api/budget")
def calculate(data: Budget):
    return budget(data)


@app.post("/api/budget/schedule")
def calculate_schedule(data: FinancedBudget):
    return project(data)


class SlipRequest(BaseModel):
    pages: list[str] = Field(min_length=1, max_length=5)
    check: Confirmation | None = None

    @model_validator(mode="after")
    def check_pages(self):
        if not 0 < sum(map(len, self.pages)) <= 16000:
            raise ValueError("invalid_pages")
        return self


@app.post("/api/payslip")
def review_slip(data: SlipRequest):
    slip = payslip(data.pages)
    return {**slip, "comparison": compare_basic(slip, data.check) if data.check else None}


def extract(raw):
    try:
        pages = read_file(raw)
        return {"text": "\n\n".join(pages), "pages": pages, "findings": findings(pages)}
    except DocumentError as error:
        raise HTTPException(error.status, error.detail) from error


@app.post("/api/read")
async def read(request: Request):
    buf = bytearray()
    async for chunk in request.stream():
        if len(buf) + len(chunk) > LIMIT:
            raise HTTPException(413, "limit")
        buf.extend(chunk)
    return await run_in_threadpool(extract, bytes(buf))


@app.get("/docs")
def documentation():
    return FileResponse(ROOT / "docs" / "index.html")


app.mount("/", StaticFiles(directory=str(WEB), html=True, check_dir=False), name="web")
