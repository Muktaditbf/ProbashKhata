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
# Phone cameras go up to 50 megapixels. Reading needs far less, so pages are scaled to SHARP.
Image.MAX_IMAGE_PIXELS = 50000000
SHARP = 2600


class DocumentError(Exception):
    def __init__(self, status, detail):
        super().__init__(detail)
        self.status = status
        self.detail = detail


def parse_words(tsv, scores):
    lines = {}
    for raw in tsv.splitlines()[1:]:
        cols = raw.split("\t", 11)
        if len(cols) != 12 or cols[0] != "5" or not cols[11].strip():
            continue
        key = tuple(cols[1:5])
        word = cols[11].strip()
        lines.setdefault(key, []).append(word)
        confidence = float(cols[10])
        if 0 <= confidence <= 100:
            scores.append((word, round(confidence, 1)))
    return "\n".join(" ".join(line) for line in lines.values())


def ocr(img, scores):
    binary = shutil.which("tesseract") or os.getenv("TESSERACT_CMD")
    if not binary:
        raise DocumentError(503, "ocr_unavailable")
    file = BytesIO()
    img = ImageOps.exif_transpose(img).convert("RGB")
    img.thumbnail((SHARP, SHARP))
    img.save(file, format="PNG")
    args = [binary, "stdin", "stdout"]
    data = ROOT / ".tessdata"
    if all((data / f"{x}.traineddata").exists() for x in ["eng", "ben"]):
        args.extend(["--tessdata-dir", str(data), "-l", "eng+ben"])
    else:
        # Container images may install language packs in the OS data directory.
        langs = os.environ.get("PK_OCR_LANGS", "eng")
        args.extend(["-l", langs])
    args.extend(["-c", "tessedit_create_tsv=1"])
    # Layout analysis keeps table cells and columns. It can find nothing on a small crop, so then read one block.
    for mode in ("3", "6"):
        result = subprocess.run([*args, "--psm", mode], input=file.getvalue(), capture_output=True, timeout=18, check=True)
        if text := parse_words(result.stdout.decode("utf8"), scores):
            break
    return text


def extract_pages(raw, metadata=None):
    def scan(img, number):
        scores = []
        text = ocr(img, scores)
        if metadata is not None:
            metadata.append(dict(page=number, method="ocr", words=len(scores),
                                 review=[dict(word=w, score=s) for w, s in scores if s < 70][:24]))
        return text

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
                        text = scan(pg.render(scale=min(4, SHARP / max(w, h))).to_pil(), i+1)
                elif metadata is not None:
                    metadata.append(dict(page=i+1, method="text", review=[]))
                items.append(text.strip())
        else:
            with Image.open(BytesIO(raw), formats=("JPEG", "PNG")) as img:
                if img.width * img.height > Image.MAX_IMAGE_PIXELS:
                    raise ValueError()
                img.draft("RGB", (SHARP, SHARP))
                items = [scan(img, 1)]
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
