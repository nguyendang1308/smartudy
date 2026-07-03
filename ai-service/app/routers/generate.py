import logging

from fastapi import APIRouter, Depends, HTTPException

from app.config import Settings, get_settings
from app.lessons import cache
from app.lessons.audio import synthesize_script
from app.lessons.generator import LessonGenerationError, generate_lesson
from app.lessons.models import LessonParams
from app.llm.gateway import LLMGateway

router = APIRouter()
logger = logging.getLogger(__name__)

_ABC = ["A", "B", "C"]


def _p2_audio_script(content: dict) -> list[dict]:
    """Build the spoken script for a Part-2 item: the stimulus, then each reply
    prefixed with its letter, each on its own 'speaker' so voices differ."""
    lines = [{"speaker": "Narrator", "text": content.get("stimulus", "")}]
    for i, opt in enumerate(content.get("options", [])[:3]):
        lines.append({"speaker": f"Choice {_ABC[i]}", "text": f"({_ABC[i]}) {opt}"})
    return lines


@router.post("/generate")
async def generate(params: LessonParams, settings: Settings = Depends(get_settings)):
    """Generate a validated TOEIC lesson (reading/listening) via the LLM gateway."""
    gateway = LLMGateway(settings)
    try:
        result = await generate_lesson(params, gateway)
    except LessonGenerationError as exc:
        logger.error("lesson generation failed: %s", exc)
        raise HTTPException(
            status_code=502,
            detail="Không sinh được bài học hợp lệ từ mô hình (thử lại sau).",
        ) from exc

    content = result["content"]

    # For Listening, synthesize the audio now (at generation time) so the client
    # can just play audio_url. Failure degrades to audio_error.
    #   * Part 2 has no script: read the spoken stimulus then the 3 replies (A/B/C).
    #   * Parts 3/4 and normal listening lessons carry a `script`.
    audio_error = False
    if content.get("skill") == "listening":
        script = _p2_audio_script(content) if content.get("part") == 2 else content.get("script", [])
        audio_url, audio_error = await synthesize_script(script, settings)
        content["audio_url"] = audio_url

    content_hash = result["content_hash"]
    cached = cache.get(content_hash) is not None
    if not cached:
        # Cache slot keyed by content_hash — see lessons/cache.py.
        # Real persistence: generated_contents.content_hash (UNIQUE) in Postgres.
        cache.put(content_hash, content)

    return {
        "content_hash": content_hash,
        "cached": cached,
        "provider": result["provider"],
        "fallback_used": result["fallback_used"],
        "audio_error": audio_error,
        "content": content,
    }
