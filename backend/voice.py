"""Speech through OpenAI. The key stays on the server and nothing is stored here."""
from functools import lru_cache
import json
import os
import secrets
from threading import BoundedSemaphore
import urllib.error
import urllib.request

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, Field
from starlette.concurrency import run_in_threadpool

from .accounts import throttle

router = APIRouter(prefix="/api/voice")
SLOTS = BoundedSemaphore(4)
LIMIT = 2 * 1024 * 1024
SOUNDS = {"audio/webm": "webm", "audio/ogg": "ogg", "audio/mp4": "mp4", "audio/wav": "wav"}
HINT = {
    "bn": "বিদেশে চাকরির অফার। বেতন, ডলার, রিয়াল, রসিদ, দালাল, এজেন্সি, চুক্তি।",
    "en": "An overseas job offer. Salary, dollars, riyals, receipt, broker, agency, contract.",
}


def ready():
    return bool(os.environ.get("OPENAI_API_KEY"))


def ask(path, body, kind):
    base = os.environ.get("PK_OPENAI_URL", "https://api.openai.com/v1")
    request = urllib.request.Request(base + path, body, {
        "Authorization": "Bearer " + os.environ["OPENAI_API_KEY"], "Content-Type": kind,
    })
    try:
        with urllib.request.urlopen(request, timeout=40) as reply:
            return reply.read()
    except (urllib.error.URLError, TimeoutError) as error:
        # The provider's message can repeat private text, so only the status goes on.
        raise HTTPException(502, f"voice_{getattr(error, 'code', None) or 'offline'}") from None


def transcribe(audio, ending, lang):
    mark = secrets.token_hex(16)
    fields = {"model": "gpt-transcribe", "languages[]": lang, "prompt": HINT[lang]}
    parts = [f'--{mark}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode()
             for k, v in fields.items()]
    parts.append(f'--{mark}\r\nContent-Disposition: form-data; name="file"; filename="a.{ending}"\r\n'
                 f"Content-Type: audio/{ending}\r\n\r\n".encode() + audio + b"\r\n")
    body = b"".join(parts) + f"--{mark}--\r\n".encode()
    text = json.loads(ask("/audio/transcriptions", body, "multipart/form-data; boundary=" + mark))["text"]
    return text.strip()[:4000]


# shortcut: gpt-4o-mini-tts is deprecated by OpenAI, move to its Realtime API before it shuts down
@lru_cache(maxsize=128)
def say(text, lang):
    return ask("/audio/speech", json.dumps({
        "model": "gpt-4o-mini-tts", "voice": "coral", "input": text, "response_format": "mp3",
        "instructions": "Speak slowly, clearly and calmly in "
        + ("natural Bangladeshi Bengali." if lang == "bn" else "simple English."),
    }).encode(), "application/json")


async def limited(request, group, limit, work, *args):
    if not ready():
        raise HTTPException(503, "voice_off")
    if not SLOTS.acquire(blocking=False):
        raise HTTPException(429, "busy")
    try:
        await run_in_threadpool(throttle, request.app.state.db, request, group, limit)
        return await run_in_threadpool(work, *args)
    finally:
        SLOTS.release()


@router.get("")
def status():
    return {"on": ready()}


@router.post("/hear")
async def hear(request: Request, lang: str = "bn"):
    ending = SOUNDS.get(request.headers.get("content-type", "").split(";")[0].strip().lower())
    if not ending or lang not in HINT:
        raise HTTPException(415, "audio_required")
    audio = bytearray()
    async for chunk in request.stream():
        if len(audio) + len(chunk) > LIMIT:
            raise HTTPException(413, "limit")
        audio.extend(chunk)
    if not audio:
        raise HTTPException(422, "invalid_input")
    return {"text": await limited(request, "hear", 15, transcribe, bytes(audio), ending, lang)}


class Speech(BaseModel):
    text: str = Field(min_length=1, max_length=600)
    lang: str = Field(pattern="^(bn|en)$")


@router.post("/speak")
async def speak(data: Speech, request: Request):
    return Response(await limited(request, "speak", 60, say, data.text, data.lang), media_type="audio/mpeg")
