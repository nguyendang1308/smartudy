"""Generate a validated TOEIC lesson via the LLM gateway."""

import hashlib
import json
import logging
import random

from app.lessons.models import LessonParams, exam_model_for, lesson_model_for
from app.lessons.prompt import build_exam_prompt, build_lesson_prompt

logger = logging.getLogger(__name__)

MAX_RETRIES = 2  # total attempts = MAX_RETRIES + 1


class LessonGenerationError(Exception):
    """Raised when no valid lesson could be produced after retries."""


def _extract_json(text: str) -> dict:
    """Parse a JSON object out of the model response (tolerates ``` fences / stray prose)."""
    if not text or not text.strip():
        raise ValueError("empty model response")
    start = text.find("{")
    end = text.rfind("}")
    if start == -1 or end == -1 or end < start:
        raise ValueError("no JSON object found in model response")
    data = json.loads(text[start : end + 1])
    if not isinstance(data, dict):
        raise ValueError("model response is not a JSON object")
    return data


def _content_hash(content: dict) -> str:
    """sha256 of the canonicalised lesson content (stable key for cache/dedup)."""
    canonical = json.dumps(content, sort_keys=True, ensure_ascii=False, separators=(",", ":"))
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


async def generate_lesson(params: LessonParams, gateway, max_retries: int = MAX_RETRIES) -> dict:
    """Build prompt -> call LLM -> parse + validate, retrying on JSON/validation/provider errors.

    Returns {content, content_hash, provider, fallback_used}. Raises LessonGenerationError
    when every attempt fails.
    """
    # Exam item bank uses its own models + prompts (parts 2..7); the learning
    # loop uses the reading/listening/grammar lesson models.
    if params.exam:
        model_cls = exam_model_for(params.part)
        build = build_exam_prompt
    else:
        model_cls = lesson_model_for(params.skill, params.part)
        build = build_lesson_prompt
    base_seed = params.seed if params.seed is not None else random.randint(1, 1_000_000)

    last_error: Exception | None = None
    for attempt in range(max_retries + 1):
        # Vary the seed per attempt so a retry doesn't reproduce the same bad output.
        attempt_params = params.model_copy(update={"seed": base_seed + attempt})
        messages = build(attempt_params)
        try:
            # Pass the lesson's JSON Schema so the model is constrained to the
            # exact structure (correct fields + valid JSON), not just any JSON.
            result = await gateway.generate(messages, model_cls.model_json_schema())
            data = _extract_json(result["content"])
            lesson = model_cls.model_validate(data)
        except Exception as exc:  # noqa: BLE001 — provider/timeout/json/validation all retry
            last_error = exc
            logger.warning(
                "generate_lesson attempt %d/%d failed: %s",
                attempt + 1,
                max_retries + 1,
                exc,
            )
            continue

        content = lesson.model_dump()
        return {
            "content": content,
            "content_hash": _content_hash(content),
            "provider": result.get("provider"),
            "fallback_used": result.get("fallback_used", False),
        }

    raise LessonGenerationError(
        f"failed to produce a valid lesson after {max_retries + 1} attempts: {last_error}"
    )
