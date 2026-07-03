"""Pydantic models for AI-generated TOEIC lessons (strict validation)."""

import re
from typing import Literal

from pydantic import BaseModel, Field, field_validator, model_validator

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

# One Part-6 blank: a run of 2+ underscores, optionally wrapping a number, e.g.
# "___", "___(1)___", "___1___". Counts each blank once regardless of numbering.
_CLOZE_BLANK_RE = re.compile(r"_{2,}(?:\s*\(?\d+\)?\s*_{2,})?")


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


class GrammarLesson(BaseModel):
    """TOEIC Part 5 — Incomplete Sentences. Each question is ONE English sentence
    with a single blank ("___"), 4 options, testing grammar OR vocabulary."""

    title: str  # English
    cert: Literal["TOEIC"] = "TOEIC"
    skill: Literal["grammar"] = "grammar"
    part: Literal[5] = 5
    level_range: str
    topic: str
    focus: str  # main grammar/vocab point, e.g. "verb tenses", "prepositions"
    questions: list[Question] = Field(min_length=5, max_length=8)

    @field_validator("questions")
    @classmethod
    def _each_has_one_blank(cls, v: list[Question]) -> list[Question]:
        for q in v:
            if "___" not in q.prompt:
                raise ValueError(f"Part 5 question must contain a blank '___': {q.prompt!r}")
        return v


class ClozeLesson(BaseModel):
    """TOEIC Part 6 — Text Completion. A short passage with numbered blanks
    (___(1)___, ___(2)___, ...); one question per blank, in order."""

    title: str  # English
    cert: Literal["TOEIC"] = "TOEIC"
    skill: Literal["grammar"] = "grammar"
    part: Literal[6] = 6
    level_range: str
    topic: str
    passage: str  # English passage containing ordered blanks (___ / ___(1)___ / ___1___)
    questions: list[Question] = Field(min_length=3, max_length=4)

    @model_validator(mode="after")
    def _blanks_match_questions(self) -> "ClozeLesson":
        # One blank per question, in order. Accept any consistent blank spelling —
        # small models are unreliable at strict numbering — as long as the COUNT
        # matches: "___", "___(1)___", "___1___" all count as one blank.
        blanks = _CLOZE_BLANK_RE.findall(self.passage)
        if len(blanks) != len(self.questions):
            raise ValueError(
                f"passage has {len(blanks)} blank(s) but there are {len(self.questions)} questions"
            )
        return self


# ===========================================================================
# Exam item-bank models (mock-test Phase 2). Each is ONE self-contained "cluster"
# stored as a generated_contents row (is_exam_item=true). Parts 5 & 6 REUSE the
# grammar models above (nội dung như cũ); the parts below are new shapes.
# ===========================================================================


class QuestionResponseItem(BaseModel):
    """TOEIC Part 2 — Question-Response. Audio-only: a spoken question/statement
    (stimulus) + 3 spoken replies A/B/C; exactly one is the best response. The
    stimulus text is kept for review but NOT shown during the test (audio_only)."""

    title: str  # English
    cert: Literal["TOEIC"] = "TOEIC"
    skill: Literal["listening"] = "listening"
    part: Literal[2] = 2
    level_range: str
    topic: str
    audio_only: bool = True
    stimulus: str  # English question/statement that is spoken
    options: list[str] = Field(min_length=3, max_length=3)  # 3 replies A/B/C
    answer_index: int = Field(ge=0, le=2)  # 0..2 (A/B/C)
    explanation: str  # TIẾNG VIỆT
    audio_url: str | None = None  # filled by the TTS step


class ConversationItem(BaseModel):
    """TOEIC Part 3 — Conversations. A short dialogue between 2-3 speakers, then
    exactly 3 questions about it. Audio synthesized with a voice per speaker."""

    title: str
    cert: Literal["TOEIC"] = "TOEIC"
    skill: Literal["listening"] = "listening"
    part: Literal[3] = 3
    level_range: str
    topic: str
    script: list[ScriptLine] = Field(min_length=4)  # a real conversation has several turns
    audio_url: str | None = None
    questions: list[Question] = Field(min_length=3, max_length=3)

    @model_validator(mode="after")
    def _two_or_three_speakers(self) -> "ConversationItem":
        speakers = {ln.speaker.strip() for ln in self.script if ln.speaker.strip()}
        if not (2 <= len(speakers) <= 3):
            raise ValueError(f"Part 3 needs 2-3 speakers, got {len(speakers)}")
        return self


class TalkItem(BaseModel):
    """TOEIC Part 4 — Talks. A single-speaker monologue/announcement, then exactly
    3 questions. One voice for the whole clip."""

    title: str
    cert: Literal["TOEIC"] = "TOEIC"
    skill: Literal["listening"] = "listening"
    part: Literal[4] = 4
    level_range: str
    topic: str
    script: list[ScriptLine] = Field(min_length=1)
    audio_url: str | None = None
    questions: list[Question] = Field(min_length=3, max_length=3)

    @model_validator(mode="after")
    def _single_speaker(self) -> "TalkItem":
        speakers = {ln.speaker.strip() for ln in self.script if ln.speaker.strip()}
        if len(speakers) > 1:
            raise ValueError(f"Part 4 is a monologue (1 speaker), got {len(speakers)}")
        return self


class MultiPassageItem(BaseModel):
    """TOEIC Part 7 — Multiple passages (double/triple). 2-3 RELATED texts
    (e.g. email + schedule, notice + reply) with 4-5 questions, some of which
    require cross-referencing more than one passage."""

    title: str
    cert: Literal["TOEIC"] = "TOEIC"
    skill: Literal["reading"] = "reading"
    part: Literal[7] = 7
    level_range: str
    topic: str
    passages: list[str] = Field(min_length=2, max_length=3)  # related texts
    questions: list[Question] = Field(min_length=4, max_length=5)


class LessonParams(BaseModel):
    """Inputs to lesson generation (also the POST /generate request body)."""

    cert: Literal["TOEIC"] = "TOEIC"
    skill: Literal["reading", "listening", "grammar"]
    # Required when skill == "grammar": 5 = Incomplete Sentences, 6 = Text Completion.
    # For exam items, part selects the TOEIC part (2..7).
    part: int | None = None
    level_range: str = Field(min_length=1, examples=["455-600"])
    topic: str = Field(min_length=1, examples=["At the airport"])
    num_questions: int = Field(default=3, ge=1, le=10)
    language_code: str = "en"
    # Optional explicit diversity seed; generator picks a random one when omitted.
    seed: int | None = None
    # Exam item-bank mode: use the exam models above (one self-contained cluster).
    exam: bool = False
    # Optional count hint (backend controls quantity by issuing multiple calls);
    # the endpoint still returns ONE item per call.
    count: int | None = None

    @model_validator(mode="after")
    def _validate_part(self) -> "LessonParams":
        if self.exam:
            if self.part not in (2, 3, 4, 5, 6, 7):
                raise ValueError("exam items require part in 2..7")
        elif self.skill == "grammar" and self.part not in (5, 6):
            raise ValueError("grammar lessons require part=5 or part=6")
        return self


# skill -> lesson model (reading/listening). Grammar resolves by part below.
LESSON_MODELS: dict[str, type[BaseModel]] = {
    "reading": ReadingLesson,
    "listening": ListeningLesson,
}

# TOEIC part -> exam item model. Parts 5 & 6 reuse the grammar lesson models.
EXAM_MODELS: dict[int, type[BaseModel]] = {
    2: QuestionResponseItem,
    3: ConversationItem,
    4: TalkItem,
    5: GrammarLesson,
    6: ClozeLesson,
    7: MultiPassageItem,
}


def lesson_model_for(skill: str, part: int | None = None) -> type[BaseModel]:
    """Resolve the pydantic model for a (skill, part). Grammar picks Part 5 vs 6."""
    if skill == "grammar":
        return ClozeLesson if part == 6 else GrammarLesson
    return LESSON_MODELS[skill]


def exam_model_for(part: int) -> type[BaseModel]:
    """Resolve the exam item model for a TOEIC part (2..7)."""
    if part not in EXAM_MODELS:
        raise ValueError(f"no exam model for part {part}")
    return EXAM_MODELS[part]
