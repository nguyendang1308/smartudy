"""Pydantic models for AI-generated TOEIC lessons (strict validation)."""

from typing import Literal

from pydantic import BaseModel, Field


class Question(BaseModel):
    id: str
    type: Literal["single_choice"] = "single_choice"
    prompt: str  # English
    options: list[str] = Field(min_length=4, max_length=4)  # exactly 4 choices
    answer_index: int = Field(ge=0, le=3)  # one correct answer, 0..3
    explanation: str  # TIẾNG VIỆT — vì sao đáp án đúng


class ScriptLine(BaseModel):
    speaker: str
    text: str  # English


class ReadingLesson(BaseModel):
    title: str  # English
    cert: Literal["TOEIC"] = "TOEIC"
    skill: Literal["reading"] = "reading"
    level_range: str
    topic: str
    passage: str  # English
    questions: list[Question] = Field(min_length=3, max_length=6)


class ListeningLesson(BaseModel):
    title: str
    cert: Literal["TOEIC"] = "TOEIC"
    skill: Literal["listening"] = "listening"
    level_range: str
    topic: str
    # Dialogue for TTS to read later (audio_url is filled by the TTS step, not the LLM).
    script: list[ScriptLine] = Field(min_length=1)
    questions: list[Question] = Field(min_length=3, max_length=6)


class LessonParams(BaseModel):
    """Inputs to lesson generation (also the POST /generate request body)."""

    cert: Literal["TOEIC"] = "TOEIC"
    skill: Literal["reading", "listening"]
    level_range: str = Field(min_length=1, examples=["455-600"])
    topic: str = Field(min_length=1, examples=["At the airport"])
    num_questions: int = Field(default=3, ge=3, le=6)
    language_code: str = "en"
    # Optional explicit diversity seed; generator picks a random one when omitted.
    seed: int | None = None


# skill -> lesson model
LESSON_MODELS: dict[str, type[BaseModel]] = {
    "reading": ReadingLesson,
    "listening": ListeningLesson,
}
