"""Turn a Listening lesson's dialogue script into ONE audio clip with a
DIFFERENT voice per speaker, so the learner can tell who is talking.

Pipeline: for each line, POST {TTS_BASE_URL}/tts with that speaker's voice to get
WAV bytes -> concatenate the clips (with a short silence between turns) -> upload
the merged WAV to MinIO -> return its public URL. Never raises: any failure
degrades to (None, audio_error=True) so /generate still ships the lesson.
"""

import asyncio
import hashlib
import io
import logging
import wave

import httpx
from minio import Minio

from app.config import Settings
from app.lessons.models import ScriptLine

logger = logging.getLogger(__name__)

# Distinct voices rotated across a dialogue's speakers (alternating gender/accent
# for maximum distinguishability). These are confirmed Kokoro voices.
VOICE_POOL = ["af_heart", "am_puck", "bf_emma", "bm_george", "bf_alice"]
_GAP_MS = 350  # silence between turns


def _text(line) -> str:
    t = line.text if isinstance(line, ScriptLine) else (line or {}).get("text", "")
    return (t or "").strip()


def _speaker(line) -> str:
    s = line.speaker if isinstance(line, ScriptLine) else (line or {}).get("speaker", "")
    return (s or "").strip()


def assign_voices(script) -> dict[str, str]:
    """Map each distinct speaker (in first-appearance order) to a pool voice."""
    order: list[str] = []
    for ln in script:
        sp = _speaker(ln) or "?"
        if sp not in order:
            order.append(sp)
    return {sp: VOICE_POOL[i % len(VOICE_POOL)] for i, sp in enumerate(order)}


async def _tts_wav(client: httpx.AsyncClient, base_url: str, text: str, voice: str) -> bytes | None:
    """POST /tts -> WAV bytes (one retry). Returns None on repeated failure."""
    url = base_url.rstrip("/") + "/tts"
    payload = {"text": text, "voice": voice, "speed": 1.0}
    for attempt in range(2):
        try:
            resp = await client.post(url, json=payload)
            resp.raise_for_status()
            return resp.content
        except Exception as exc:  # noqa: BLE001
            logger.warning("tts line attempt %d/2 (voice=%s) failed: %s", attempt + 1, voice, exc)
    return None


def _concat_wavs(wavs: list[bytes], gap_ms: int = _GAP_MS) -> bytes:
    """Concatenate same-format WAV clips, inserting a short silence between each."""
    out = io.BytesIO()
    writer: wave.Wave_write | None = None
    silence = b""
    try:
        for i, raw in enumerate(wavs):
            reader = wave.open(io.BytesIO(raw), "rb")
            if writer is None:
                writer = wave.open(out, "wb")
                writer.setparams(reader.getparams())
                nframes = int(reader.getframerate() * gap_ms / 1000)
                silence = b"\x00" * (nframes * reader.getsampwidth() * reader.getnchannels())
            if i > 0 and silence:
                writer.writeframes(silence)
            writer.writeframes(reader.readframes(reader.getnframes()))
            reader.close()
    finally:
        if writer is not None:
            writer.close()
    return out.getvalue()


def _upload(settings: Settings, data: bytes) -> str:
    """Upload the merged WAV to MinIO (keyed by content hash) and return its URL."""
    client = Minio(
        settings.minio_endpoint,
        access_key=settings.minio_access_key,
        secret_key=settings.minio_secret_key,
        secure=settings.minio_secure,
    )
    key = "tts/" + hashlib.sha256(data).hexdigest() + ".wav"
    client.put_object(
        settings.minio_bucket, key, io.BytesIO(data), length=len(data), content_type="audio/wav"
    )
    return f"{settings.minio_public_base.rstrip('/')}/{settings.minio_bucket}/{key}"


async def synthesize_script(script, settings: Settings) -> tuple[str | None, bool]:
    """Synthesize the dialogue with a per-speaker voice and return
    (audio_url, audio_error). Never raises.

    TODO: cache per (text, voice) line via /tts/store to skip re-synth on retry.
    """
    lines = [ln for ln in (script or []) if _text(ln)]
    if not lines or not settings.tts_base_url:
        return None, True

    voices = assign_voices(lines)
    timeout = settings.tts_timeout_ms / 1000
    try:
        segments: list[bytes] = []
        async with httpx.AsyncClient(timeout=timeout) as client:
            for ln in lines:
                voice = voices.get(_speaker(ln) or "?", settings.tts_default_voice)
                wav = await _tts_wav(client, settings.tts_base_url, _text(ln), voice)
                if wav is None:
                    return None, True
                segments.append(wav)
        merged = _concat_wavs(segments)
        url = await asyncio.to_thread(_upload, settings, merged)
        return url, False
    except Exception as exc:  # noqa: BLE001 — degrade gracefully, never crash /generate
        logger.error("multi-voice tts failed; lesson without audio: %s", exc)
        return None, True
