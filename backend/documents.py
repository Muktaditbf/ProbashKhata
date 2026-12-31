"""Keep real page boundaries until the legacy API serializes its response."""

from io import BytesIO
from pathlib import Path
from threading import Lock
import os
import re
import shutil
import subprocess

from PIL import Image, ImageChops, ImageFilter, ImageOps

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
        word = mended(cols[11].strip())
        lines.setdefault(key, []).append(word)
        confidence = float(cols[10])
        if 0 <= confidence <= 100:
            scores.append((word, round(confidence, 1)))
    return "\n".join(" ".join(line) for line in lines.values())


def garbled(text, scanned):
    """A scanner's hidden text, or an old Bangla font such as Bijoy, comes out as random signs."""
    parts = [w for w in text.split() if re.search(r"[^\W\d_]", w)]
    good = sum(bool(re.fullmatch(
        r"[(\[\"'“‘]*(?:[A-Z]?[a-z]+|[A-Z]+|[A-Z][a-z]+[A-Z][a-z]+|[\u0980-\u09ff\u200c\u200d।]+|[\u0600-\u06ff]+)"
        r"(?:['’&/.@:-]+[\w.\u0980-\u09ff-]*)*[)\]\"'”’.,;:!?।…*-]*", w)) for w in parts)
    # Under a page picture the scan itself is there to read, so only near-perfect text is kept.
    return good < len(parts) * (.93 if scanned else .7)


def flatten(img):
    """Even out shadows and faint print, and enlarge small photos."""
    img = ImageOps.exif_transpose(img).convert("L")
    share = min(3, SHARP / max(img.size))
    img = img.resize([max(1, round(x * share)) for x in img.size], Image.LANCZOS)
    small = img.resize([max(1, x // 16) for x in img.size])
    paper = small.filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(4)).resize(img.size, Image.BICUBIC)
    return ImageOps.autocontrast(ImageChops.invert(ImageChops.subtract(paper, img)), cutoff=(1, 20))


def mended(word):
    """The English model takes Bangla 3, 4 and 0 for look-alikes. Only fixed where Bangla digits stand beside them."""
    if re.search("[০-৯]", word) and not re.search("[1-79A-Za-z]", word):
        word = word.translate({ord("8"): "৪", ord("0"): "০"})
    return "৩" if word == "©" else word


def ocr(img, scores):
    binary = shutil.which("tesseract") or os.getenv("TESSERACT_CMD")
    if not binary:
        raise DocumentError(503, "ocr_unavailable")
    file = BytesIO()
    flatten(img).save(file, format="PNG")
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
        result = subprocess.run([*args, "--psm", mode], input=file.getvalue(), capture_output=True, timeout=40, check=True)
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

            import pypdfium2 as pdfium

            reader = PdfReader(BytesIO(raw))
            if reader.is_encrypted or len(reader.pages) > 5:
                raise DocumentError(422, "short_pdf_required")
            items = []
            for i, page in enumerate(reader.pages):
                text = page.extract_text() or ""
                with pdfium.PdfDocument(raw) as doc:
                    pg = doc[i]
                    w, h = pg.get_size()
                    pictures = [x.get_bounds() for x in pg.get_objects(filter=[pdfium.raw.FPDF_PAGEOBJ_IMAGE])]
                    scanned = any((x[2] - x[0]) * (x[3] - x[1]) > .6 * w * h for x in pictures)
                    if not text.strip() or garbled(text, scanned):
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
