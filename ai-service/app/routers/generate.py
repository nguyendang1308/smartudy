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

    # For Listening, synthesize the dialogue to audio now (at test-creation time)
    # so the client can just play audio_url. Failure degrades to audio_error.
    audio_error = False
    if content.get("skill") == "listening":
        audio_url, audio_error = await synthesize_script(content.get("script", []), settings)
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
