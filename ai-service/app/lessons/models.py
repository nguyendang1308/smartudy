"""Pydantic models for AI-generated TOEIC lessons (strict validation)."""

import re
from typing import Literal

from pydantic import BaseModel, Field, field_validator

# Small local models sometimes collapse several candidate question stems into one
# prompt, e.g. "What is the correct answer? (Choose: What does X have? / What does
# Y give? / ...)". A prompt like that is unusable, so we reject it here — the
# generator's retry loop then regenerates with a fresh seed. We target the
# artifact's tell-tale markers only (the meta phrase + a "choose/pick/select" list
# header), NOT the bare verbs — "What does the guest choose?" is a valid stem.
_BAD_PROMPT_PATTERNS = re.compile(
    r"correct answer"  # "What is the correct answer? ..."
    r"|\b(choose|select|pick)\b\s*[:(]"  # "Choose:" / "Pick (" list header
    r"|\b(choose|select|pick) the correct\b",  # "Pick the correct option"
    re.IGNORECASE,
)


class Question(BaseModel):
    id: str
    type: Literal["single_choice"] = "single_choice"
    prompt: str  # English
    options: list[str] = Field(min_length=4, max_length=4)  # exactly 4 choices
    answer_index: int = Field(ge=0, le=3)  # one correct answer, 0..3
    explanation: str  # TIẾNG VIỆT — vì sao đáp án đúng

    @field_validator("prompt")
    @classmethod
    def _prompt_is_single_question(cls, v: str) -> str:
        text = v.strip()
        if len(text) < 8:
            raise ValueError("question prompt too short")
        # A real stem asks one thing. Two or more "?" means several questions were
        # merged into one — the classic degenerate output we want to reject.
        if text.count("?") >= 2:
            raise ValueError(f"prompt contains multiple questions: {text!r}")
        if _BAD_PROMPT_PATTERNS.search(text):
            raise ValueError(f"prompt is a meta-question, not a real stem: {text!r}")
        return text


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
    # up to 10: plain lessons ask for ~5, checkpoints 8, boss nodes 10.
    questions: list[Question] = Field(min_length=3, max_length=10)


class ListeningLesson(BaseModel):
    title: str
    cert: Literal["TOEIC"] = "TOEIC"
    skill: Literal["listening"] = "listening"
    level_range: str
    topic: str
    # Dialogue for TTS to read later (audio_url is filled by the TTS step, not the LLM).
    script: list[ScriptLine] = Field(min_length=1)
    # Filled in by the audio step (POST /tts/store) after the script is validated;
    # stays null if TTS is unavailable (the response then carries audio_error=true).
    audio_url: str | None = None
    questions: list[Question] = Field(min_length=3, max_length=10)


class LessonParams(BaseModel):
    """Inputs to lesson generation (also the POST /generate request body)."""

    cert: Literal["TOEIC"] = "TOEIC"
    skill: Literal["reading", "listening"]
    level_range: str = Field(min_length=1, examples=["455-600"])
    topic: str = Field(min_length=1, examples=["At the airport"])
    num_questions: int = Field(default=3, ge=3, le=10)
    language_code: str = "en"
    # Optional explicit diversity seed; generator picks a random one when omitted.
    seed: int | None = None


# skill -> lesson model
LESSON_MODELS: dict[str, type[BaseModel]] = {
    "reading": ReadingLesson,
    "listening": ListeningLesson,
}
