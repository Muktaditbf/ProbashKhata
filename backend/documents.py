"""Keep real page boundaries until the legacy API serializes its response."""

from io import BytesIO
from pathlib import Path
from threading import Lock
import os
import shutil
import subprocess

from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[1]
guard = Lock()
Image.MAX_IMAGE_PIXELS = 16000000


class DocumentError(Exception):
    def __init__(self, status, detail):
        super().__init__(detail)
        self.status = status
        self.detail = detail


def ocr(img):
    binary = shutil.which("tesseract") or os.getenv("TESSERACT_CMD")
    if not binary:
        raise DocumentError(503, "ocr_unavailable")
    file = BytesIO()
    ImageOps.exif_transpose(img).convert("RGB").save(file, format="PNG")
    args = [binary, "stdin", "stdout", "--psm", "6"]
    data = ROOT / ".tessdata"
    if all((data / f"{x}.traineddata").exists() for x in ["eng", "ben"]):
        args.extend(["--tessdata-dir", str(data), "-l", "eng+ben"])
    else:
        # Container images may install language packs in the OS data directory.
        langs = os.environ.get("PK_OCR_LANGS", "eng")
        args.extend(["-l", langs])
    return (
        subprocess.run(
            args, input=file.getvalue(), capture_output=True, timeout=18, check=True
        )
        .stdout.decode("utf-8")
        .strip()
    )


def extract_pages(raw):
    if not guard.acquire(blocking=False):
        raise DocumentError(429, "busy")
    try:
        if raw.startswith(b"%PDF"):
            from pypdf import PdfReader

            reader = PdfReader(BytesIO(raw))
            if reader.is_encrypted or len(reader.pages) > 5:
                raise DocumentError(422, "short_pdf_required")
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
        else:
            with Image.open(BytesIO(raw), formats=("JPEG", "PNG")) as img:
                if img.width * img.height > 16000000:
                    raise ValueError()
                items = [ocr(img)]
        result = "\n\n".join(items)
        if not result.strip() or len(result) > 16000:
            raise DocumentError(422, "review_text")
        return items
    except ImportError as error:
        raise DocumentError(503, "pdf_unavailable") from error
    except DocumentError:
        raise
    except Exception:
        raise DocumentError(422, "unreadable")
    finally:
        guard.release()
