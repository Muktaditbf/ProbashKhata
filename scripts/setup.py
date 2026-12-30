"""Run with Python 3.11+ from a fresh checkout."""

from pathlib import Path
import hashlib, os, shutil, subprocess, sys, urllib.request

root = Path(__file__).resolve().parents[1]
os.chdir(root)
if sys.version_info < (3, 11):
    raise SystemExit("Use Python 3.11+ (tested 3.12)")


def run(*a):
    subprocess.run(a, check=True)


npm = shutil.which("npm.cmd" if os.name == "nt" else "npm")
if not npm:
    raise SystemExit("Install Node.js 22.12+ with npm.")
py = root / ".venv" / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
if not py.exists():
    run(sys.executable, "-m", "venv", ".venv")
run(py, "-m", "pip", "install", "-r", "backend/requirements.lock")
run(npm, "--prefix", "frontend", "ci", "--no-audit", "--no-fund")
run(npm, "--prefix", "frontend", "run", "build")
run(py, "-m", "unittest", "discover", "-s", "backend/tests")
folder = root / ".tessdata"
folder.mkdir(exist_ok=True)
for lang, digest in [
    ("ben", "31163084c279aaebd376216f0c3d5c17ad4b5fee8db49dae79c20000b5de5964"),
    ("eng", "7d4322bd2a7749724879683fc3912cb542f19906c83bcc1a52132556427170b2"),
]:
    target = folder / (lang + ".traineddata")
    if target.exists() and hashlib.sha256(target.read_bytes()).hexdigest() == digest:
        continue
    try:
        with urllib.request.urlopen(
            "https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/main/"
            + target.name,
            timeout=25,
        ) as res:
            data = res.read(7000000)
        if hashlib.sha256(data).hexdigest() != digest:
            raise ValueError("Checksum changed")
        target.write_bytes(data)
    except Exception as e:
        print("OCR language unavailable:", lang, e)
if not shutil.which("tesseract"):
    print(
        "For image OCR install Tesseract 5 and set PATH or TESSERACT_CMD. Text and text PDFs work without it."
    )
print("Ready. Run START.cmd on Windows or .venv/bin/python -m uvicorn backend.main:app")
