from pathlib import Path
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from starlette.concurrency import run_in_threadpool
from .documents import DocumentError, extract_pages
from .engine import Check, Budget, analyze, budget

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / "frontend" / "dist"
app = FastAPI(docs_url=None, redoc_url=None)
LIMIT = 5 * 1024 * 1024


@app.middleware("http")
async def secure(request: Request, call_next):
    response = await call_next(request)
    response.headers.update(
        {
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "no-store",
            "X-Frame-Options": "DENY",
            "Referrer-Policy": "no-referrer",
            "Content-Security-Policy": "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; object-src 'none'; frame-ancestors 'none'",
        }
    )
    return response


@app.post("/api/check")
def check(data: Check):
    return analyze(data)


@app.post("/api/budget")
def calculate(data: Budget):
    return budget(data)


def extract(raw):
    try:
        return {"text": "\n\n".join(extract_pages(raw))}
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
