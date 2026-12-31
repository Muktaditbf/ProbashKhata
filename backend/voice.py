"""Speech through Google Gemini. The key stays on the server and nothing is stored here."""
import base64
from functools import lru_cache
import json
import os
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
SOUNDS = {"audio/webm": "audio/webm", "audio/ogg": "audio/ogg", "audio/mp4": "audio/m4a"}
LANGS = {"bn": "Bengali", "en": "English"}


def ready():
    return bool(os.environ.get("GEMINI_API_KEY"))


def ask(model, parts, config, timeout=25):
    base = os.environ.get("PK_GEMINI_URL", "https://generativelanguage.googleapis.com/v1beta/models/")
    body = json.dumps({"contents": [{"parts": parts}], "generationConfig": config}).encode()
    request = urllib.request.Request(f"{base}{model}:generateContent", body, {
        "x-goog-api-key": os.environ["GEMINI_API_KEY"], "Content-Type": "application/json",
    })
    try:
        with urllib.request.urlopen(request, timeout=timeout) as reply:
            candidate = json.load(reply)["candidates"][0]
        return candidate.get("content", {}).get("parts", [])
    except (urllib.error.URLError, TimeoutError) as error:
        # The provider's message can repeat private text, so only the status goes on.
        raise HTTPException(502, f"voice_{getattr(error, 'code', None) or 'offline'}") from None
    except (KeyError, IndexError, ValueError):
        raise HTTPException(502, "voice_empty") from None


def transcribe(audio, kind, lang):
    parts = ask("gemini-3.5-flash-lite", [
        {"inlineData": {"mimeType": kind, "data": base64.b64encode(audio).decode()}},
        {"text": f"Write down exactly what is said, in {LANGS[lang]}. Reply with the spoken words only. "
                 "If nobody speaks, reply with NONE. The recording is about an overseas job offer."},
    ], {"temperature": 0})
    text = "".join(p.get("text", "") for p in parts if not p.get("thought")).strip()
    return "" if text.strip(".").upper() == "NONE" else text[:4000]


@lru_cache(maxsize=64)
def say(text):
    for part in ask("gemini-3.8-flash-lite-tts", [{"text": text}], {
        "responseModalities": ["AUDIO"],
        "speechConfig": {"voiceConfig": {"prebuiltVoiceConfig": {"voiceName": "Kore"}}},
    }):
        if "inlineData" in part:
            return base64.b64decode(part["inlineData"]["data"])
    raise HTTPException(502, "voice_empty")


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
    kind = SOUNDS.get(request.headers.get("content-type", "").split(";")[0].strip().lower())
    if not kind or lang not in LANGS:
        raise HTTPException(415, "audio_required")
    audio = bytearray()
    async for chunk in request.stream():
        if len(audio) + len(chunk) > LIMIT:
            raise HTTPException(413, "limit")
        audio.extend(chunk)
    if not audio:
        raise HTTPException(422, "invalid_input")
    return {"text": await limited(request, "hear", 15, transcribe, bytes(audio), kind, lang)}


class Speech(BaseModel):
    text: str = Field(min_length=1, max_length=600)


@router.post("/speak")
async def speak(data: Speech, request: Request):
    return Response(await limited(request, "speak", 60, say, data.text), media_type="audio/wav")
