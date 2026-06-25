"""Fast tests for lesson generation using the mock LLM provider (no model server)."""

import asyncio
import os
import sys

# Make `app` importable when running pytest from anywhere.
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app.config import Settings  # noqa: E402
from app.lessons.generator import generate_lesson  # noqa: E402
from app.lessons.models import LessonParams, ListeningLesson, ReadingLesson  # noqa: E402
from app.llm.gateway import LLMGateway  # noqa: E402


def _mock_gateway() -> LLMGateway:
    return LLMGateway(Settings(llm_provider="mock"))


def test_reading_lesson_validates() -> None:
    params = LessonParams(skill="reading", level_range="455-600", topic="At the airport", num_questions=3)
    result = asyncio.run(generate_lesson(params, _mock_gateway()))

    assert result["content_hash"]
    assert result["provider"] == "mock"

    lesson = ReadingLesson.model_validate(result["content"])  # strict re-validation
    assert lesson.skill == "reading"
    assert lesson.cert == "TOEIC"
    assert len(lesson.questions) == 3
    for q in lesson.questions:
        assert len(q.options) == 4
        assert 0 <= q.answer_index <= 3
        assert q.explanation  # Vietnamese explanation present


def test_listening_lesson_validates() -> None:
    params = LessonParams(skill="listening", level_range="255-450", topic="Hotel check-in", num_questions=4)
    result = asyncio.run(generate_lesson(params, _mock_gateway()))

    lesson = ListeningLesson.model_validate(result["content"])
    assert lesson.skill == "listening"
    assert len(lesson.script) >= 1
    assert len(lesson.questions) == 4


def test_diversity_seed_changes_hash() -> None:
    common = dict(skill="reading", level_range="455-600", topic="At the airport", num_questions=3)
    r1 = asyncio.run(generate_lesson(LessonParams(seed=1, **common), _mock_gateway()))
    r2 = asyncio.run(generate_lesson(LessonParams(seed=2, **common), _mock_gateway()))
    assert r1["content_hash"] != r2["content_hash"]
