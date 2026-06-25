"""Mock LLM provider — returns a valid lesson JSON without a real model server.

Enabled via LLM_PROVIDER=mock. Reads the [params] block embedded in the prompt
(see lessons/prompt.py) so it produces the requested skill / question count.
"""

import json
import re

from app.llm.base import LLMProvider
from app.schemas import Message

_OPTION_SETS = [
    ["since", "for", "from", "at"],
    ["meet", "catch", "take", "do"],
    ["postponed", "postpone", "postponing", "postpones"],
    ["by", "until", "since", "on"],
]


def _grab(text: str, key: str, default: str) -> str:
    m = re.search(rf"{re.escape(key)}=([^\n]+)", text)
    return m.group(1).strip() if m else default


def _questions(n: int, seed: str) -> list[dict]:
    out = []
    for i in range(n):
        opts = _OPTION_SETS[i % len(_OPTION_SETS)]
        out.append(
            {
                "id": f"q{i + 1}",
                "type": "single_choice",
                "prompt": f"[mock seed {seed}] Choose the correct word for sentence {i + 1}.",
                "options": list(opts),
                "answer_index": i % 4,
                "explanation": "Đáp án đúng theo ngữ pháp/ngữ cảnh TOEIC (giải thích mẫu).",
            }
        )
    return out


class MockProvider(LLMProvider):
    name = "mock"

    async def generate(self, messages: list[Message], response_schema: dict | None = None) -> str:
        text = "\n".join(m.content for m in messages)
        skill = _grab(text, "skill", "reading")
        level = _grab(text, "level_range", "455-600")
        topic = _grab(text, "topic", "General")
        seed = _grab(text, "variation_seed", "0")
        try:
            n = int(_grab(text, "num_questions", "3"))
        except ValueError:
            n = 3
        n = max(3, min(6, n))

        if skill == "listening":
            lesson = {
                "title": f"Listening: {topic}",
                "cert": "TOEIC",
                "skill": "listening",
                "level_range": level,
                "topic": topic,
                "script": [
                    {"speaker": "Man", "text": f"Excuse me, I have a question about {topic}."},
                    {"speaker": "Woman", "text": "Of course. Let me check that for you right away."},
                ],
                "questions": _questions(n, seed),
            }
        else:
            lesson = {
                "title": f"Reading: {topic}",
                "cert": "TOEIC",
                "skill": "reading",
                "level_range": level,
                "topic": topic,
                "passage": (
                    f"This is a mock TOEIC reading passage about {topic}. "
                    "It mimics the tone of a workplace notice so the lesson schema can be validated end to end."
                ),
                "questions": _questions(n, seed),
            }
        return json.dumps(lesson, ensure_ascii=False)
