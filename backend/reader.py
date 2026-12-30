"""Bound document parsing in a short-lived process without database credentials."""
import json
import os
from pathlib import Path
import subprocess
import sys
from threading import BoundedSemaphore

from .documents import DocumentError, extract_pages

_slot = BoundedSemaphore(1)


def read_file(raw):
    # OCR is heavy, so documents take turns. A short queue beats an instant refusal.
    if not _slot.acquire(timeout=20):
        raise DocumentError(429, "busy")
    try:
        keys = ("PATH", "SystemRoot", "TESSERACT_CMD", "PK_OCR_LANGS", "TESSDATA_PREFIX",
                "LANG", "TMPDIR", "TEMP", "TMP", "PYTHONDONTWRITEBYTECODE")
        env = {key: os.environ[key] for key in keys if key in os.environ}
        env["OMP_THREAD_LIMIT"] = "1"
        result = subprocess.run(
            [sys.executable, "-m", "backend.reader"], cwd=Path(__file__).resolve().parents[1],
            input=raw, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
            timeout=40, env=env, check=True,
        )
        message = json.loads(result.stdout)
        if "status" in message:
            raise DocumentError(message["status"], message["detail"])
        return message["pages"], message["quality"]
    except (subprocess.SubprocessError, ValueError, KeyError, OSError) as error:
        raise DocumentError(422, "unreadable") from error
    finally:
        _slot.release()


if __name__ == "__main__":
    if sys.platform.startswith("linux"):
        import resource
        for kind, limit in ((resource.RLIMIT_AS, 768 * 1024**2), (resource.RLIMIT_CPU, 30)):
            _, hard = resource.getrlimit(kind)
            cap = limit if hard == resource.RLIM_INFINITY else min(limit, hard)
            resource.setrlimit(kind, (cap, cap))
    try:
        quality = []
        pages = extract_pages(sys.stdin.buffer.read(), quality)
        print(json.dumps(dict(pages=pages, quality=quality)))
    except DocumentError as error:
        print(json.dumps({"status": error.status, "detail": error.detail}))
