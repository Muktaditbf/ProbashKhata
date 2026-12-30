from io import BytesIO
from pathlib import Path
from threading import Lock
import shutil
import subprocess
import os
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from starlette.concurrency import run_in_threadpool
from PIL import Image, ImageOps
from pypdf import PdfReader
from .engine import Check, Budget, analyze, budget

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / "frontend" / "dist"
app = FastAPI(docs_url=None, redoc_url=None)
guard = Lock()
LIMIT = 5 * 1024 * 1024
Image.MAX_IMAGE_PIXELS = 16000000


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


def ocr(img):
    binary = shutil.which("tesseract") or os.getenv("TESSERACT_CMD")
    if not binary:
        raise HTTPException(503, "ocr_unavailable")
    file = BytesIO()
    ImageOps.exif_transpose(img).convert("RGB").save(file, format="PNG")
    args = [binary, "stdin", "stdout", "--psm", "6"]
    data = ROOT / ".tessdata"
    if all((data / f"{x}.traineddata").exists() for x in ["eng", "ben"]):
        args.extend(["--tessdata-dir", str(data), "-l", "eng+ben"])
    else:
        args.extend(["-l", "eng"])
    return (
        subprocess.run(
            args, input=file.getvalue(), capture_output=True, timeout=18, check=True
        )
        .stdout.decode("utf-8")
        .strip()
    )


def extract(raw):
    if not guard.acquire(blocking=False):
        raise HTTPException(429, "busy")
    try:
        if raw.startswith(b"%PDF"):
            reader = PdfReader(BytesIO(raw))
            if reader.is_encrypted or len(reader.pages) > 5:
                raise HTTPException(422, "short_pdf_required")
            items = []
            for i, page in enumerate(reader.pages):
                text = page.extract_text() or ""
                if not text.strip():
                    import pypdfium2 as pdfium

                    with pdfium.PdfDocument(raw) as doc:
                        pg = doc[i]
                        w, h = pg.get_size()
                        if not 0 < max(w, h) < 10000:
                            raise ValueError()
                        text = ocr(pg.render(scale=min(2, 1800 / max(w, h))).to_pil())
                items.append(text.strip())
            result = "\n\n".join(items)
        else:
            with Image.open(BytesIO(raw), formats=("JPEG", "PNG")) as img:
                if img.width * img.height > 16000000:
                    raise ValueError()
                result = ocr(img)
        if not result.strip() or len(result) > 16000:
            raise HTTPException(422, "review_text")
        return {"text": result}
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(422, "unreadable")
    finally:
        guard.release()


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
