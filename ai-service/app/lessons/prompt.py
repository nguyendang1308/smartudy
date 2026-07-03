"""Builds the system + user messages for lesson generation."""

from app.lessons.models import LessonParams
from app.schemas import Message

_SKILL_LABEL = {
    "reading": "Đọc (Reading)",
    "listening": "Nghe (Listening)",
    "grammar": "Ngữ pháp/Từ vựng (Grammar)",
}

# Rotating Part-5 focus points — the generator suggests one per seed so repeated
# generations vary the grammar/vocab tested. Part 6 mixes several, so it has none.
_FOCUS_BANK = [
    "verb tenses",
    "subject-verb agreement",
    "prepositions",
    "conjunctions",
    "relative clauses",
    "word form (part of speech)",
    "comparatives and superlatives",
    "conditionals",
    "pronouns",
    "fixed expressions / collocations",
]


def _focus_for(seed: int | None) -> str:
    if seed is None:
        return _FOCUS_BANK[0]
    return _FOCUS_BANK[seed % len(_FOCUS_BANK)]


# JSON skeletons the model must follow exactly (no markdown, no extra prose).
_READING_SCHEMA = """{
  "title": "string (English)",
  "cert": "TOEIC",
  "skill": "reading",
  "level_range": "string",
  "topic": "string",
  "passage": "string (English reading passage)",
  "questions": [
    {
      "id": "q1",
      "type": "single_choice",
      "prompt": "string (English question)",
      "options": ["string", "string", "string", "string"],
      "answer_index": 0,
      "explanation": "string (TIẾNG VIỆT, ngắn gọn vì sao đúng)"
    }
  ]
}"""

_LISTENING_SCHEMA = """{
  "title": "string (English)",
  "cert": "TOEIC",
  "skill": "listening",
  "level_range": "string",
  "topic": "string",
  "script": [
    { "speaker": "string", "text": "string (English line, for TTS to read)" }
  ],
  "questions": [
    {
      "id": "q1",
      "type": "single_choice",
      "prompt": "string (English question)",
      "options": ["string", "string", "string", "string"],
      "answer_index": 0,
      "explanation": "string (TIẾNG VIỆT, ngắn gọn vì sao đúng)"
    }
  ]
}"""

_GRAMMAR_SCHEMA = """{
  "title": "string (English)",
  "cert": "TOEIC",
  "skill": "grammar",
  "part": 5,
  "level_range": "string",
  "topic": "string",
  "focus": "string (điểm ngữ pháp/từ vựng chính, tiếng Anh)",
  "questions": [
    {
      "id": "q1",
      "type": "single_choice",
      "prompt": "string (MỘT câu tiếng Anh có đúng một chỗ trống '___')",
      "options": ["string", "string", "string", "string"],
      "answer_index": 0,
      "explanation": "string (TIẾNG VIỆT, nêu điểm ngữ pháp/lý do)"
    }
  ]
}"""

_CLOZE_SCHEMA = """{
  "title": "string (English)",
  "cert": "TOEIC",
  "skill": "grammar",
  "part": 6,
  "level_range": "string",
  "topic": "string",
  "passage": "string (đoạn tiếng Anh có các chỗ trống đánh số: ___(1)___, ___(2)___, ...)",
  "questions": [
    {
      "id": "q1",
      "type": "single_choice",
      "prompt": "Blank (1)",
      "options": ["string", "string", "string", "string"],
      "answer_index": 0,
      "explanation": "string (TIẾNG VIỆT, giải thích cho chỗ trống này)"
    }
  ]
}"""


def _num_for(params: LessonParams) -> int:
    """Question count clamped to what the target model accepts."""
    n = params.num_questions
    if params.skill == "grammar":
        return max(3, min(4, n)) if params.part == 6 else max(5, min(8, n))
    return n


def _grammar_p5_prompt(params: LessonParams, num: int) -> list[Message]:
    focus = _focus_for(params.seed)
    system = (
        "Bạn là chuyên gia ra đề TOEIC Part 5 (Incomplete Sentences). "
        f"Sinh {num} câu điền chỗ trống cấp độ {params.level_range} (thang điểm TOEIC), "
        f"bối cảnh chủ đề \"{params.topic}\". Yêu cầu:\n"
        " - Mỗi câu là MỘT câu tiếng Anh hoàn chỉnh, đúng văn phong TOEIC, có ĐÚNG một chỗ trống viết là \"___\".\n"
        f" - Trọng tâm chính của bài: {focus} (đa số câu xoay quanh điểm này, có thể xen vài câu từ vựng).\n"
        " - Mỗi câu có ĐÚNG 4 lựa chọn, chỉ 1 đáp án đúng (answer_index 0..3). Các lựa chọn sai (distractor) "
        "phải hợp lý kiểu TOEIC: sai thì/thể, sai từ loại (word form), giới từ gần đúng, sai sự hoà hợp chủ-vị...\n"
        " - explanation bằng TIẾNG VIỆT, 1 câu ngắn nêu điểm ngữ pháp/lý do chọn đáp án.\n"
        " - Trường \"focus\" ghi lại điểm ngữ pháp/từ vựng chính (tiếng Anh).\n"
        " - Đa dạng, không lặp câu cũ; dùng variation_seed để đổi nội dung.\n"
        " - CHỈ trả về JSON đúng schema, KHÔNG kèm chữ nào khác, không markdown, không ```.\n\n"
        f"SCHEMA JSON (bắt buộc):\n{_GRAMMAR_SCHEMA}"
    )
    user = (
        "[params]\n"
        f"skill=grammar\npart=5\ncert={params.cert}\n"
        f"level_range={params.level_range}\ntopic={params.topic}\n"
        f"focus={focus}\nnum_questions={num}\nvariation_seed={params.seed}\n"
        "[/params]\n\n"
        f"Sinh đúng {num} câu Part 5, mỗi câu có một chỗ trống \"___\". "
        "Trả về DUY NHẤT một object JSON đúng schema."
    )
    return [Message(role="system", content=system), Message(role="user", content=user)]


def _grammar_p6_prompt(params: LessonParams, num: int) -> list[Message]:
    system = (
        "Bạn là chuyên gia ra đề TOEIC Part 6 (Text Completion). "
        f"Sinh một đoạn văn ngắn cấp độ {params.level_range} (thang điểm TOEIC) về chủ đề "
        f"\"{params.topic}\". Yêu cầu:\n"
        " - Đoạn văn tiếng Anh thực tế (email/thông báo/memo/quảng cáo...), khoảng 60-90 từ.\n"
        f" - Có CHÍNH XÁC {num} chỗ trống trong \"passage\", mỗi chỗ viết bằng ba dấu gạch dưới có đánh số: "
        "___(1)___, ___(2)___, ... theo THỨ TỰ. KHÔNG thêm/bớt chỗ trống; đếm kỹ cho đủ.\n"
        f" - Tạo CHÍNH XÁC {num} question theo đúng thứ tự chỗ trống; question.prompt ghi \"Blank (1)\", \"Blank (2)\", ...\n"
        " - Mỗi chỗ trống có 4 lựa chọn, 1 đúng (answer_index 0..3). Trộn các loại: ngữ pháp (thì/từ loại/giới từ), "
        "từ vựng, và TỪ NỐI/câu chuyển ý (however, therefore, in addition, as a result...). Distractor kiểu TOEIC.\n"
        " - explanation TIẾNG VIỆT ngắn cho TỪNG chỗ trống, nêu lý do.\n"
        " - Đa dạng, dùng variation_seed để đổi nội dung.\n"
        " - CHỈ trả về JSON đúng schema, KHÔNG kèm chữ nào khác, không markdown, không ```.\n\n"
        f"SCHEMA JSON (bắt buộc):\n{_CLOZE_SCHEMA}"
    )
    user = (
        "[params]\n"
        f"skill=grammar\npart=6\ncert={params.cert}\n"
        f"level_range={params.level_range}\ntopic={params.topic}\n"
        f"num_questions={num}\nvariation_seed={params.seed}\n"
        "[/params]\n\n"
        f"Sinh một đoạn có đúng {num} chỗ trống ___(1)___...___({num})___ và đúng {num} question khớp thứ tự. "
        "Trả về DUY NHẤT một object JSON đúng schema."
    )
    return [Message(role="system", content=system), Message(role="user", content=user)]


def _reading_listening_prompt(params: LessonParams) -> list[Message]:
    skill = params.skill
    skill_label = _SKILL_LABEL[skill]
    schema = _LISTENING_SCHEMA if skill == "listening" else _READING_SCHEMA

    system = (
        "Bạn là chuyên gia ra đề TOEIC. Sinh một bài học "
        f"{skill_label} cấp độ {params.level_range} (thang điểm TOEIC) về chủ đề "
        f"\"{params.topic}\". Yêu cầu:\n"
        " - Văn bản/đoạn hội thoại và câu hỏi/đáp án bằng TIẾNG ANH, đúng văn phong và độ khó "
        "của TOEIC ở dải điểm đó.\n"
        " - NGẮN GỌN để sinh nhanh: đoạn đọc tối đa ~90 từ; hội thoại 3-5 lượt thoại ngắn; "
        "mỗi explanation chỉ 1 câu TIẾNG VIỆT (~15-20 từ), đi thẳng vào lý do đúng.\n"
        " - Đa dạng, không lặp lại bài cũ; tình huống thực tế (công sở, du lịch, email, thông báo...).\n"
        " - Mỗi câu trắc nghiệm có ĐÚNG 4 lựa chọn, chỉ 1 đáp án đúng (answer_index 0..3).\n"
        " - QUAN TRỌNG: mỗi \"prompt\" là MỘT câu hỏi trực tiếp duy nhất về nội dung (chỉ 1 dấu \"?\"). "
        "TUYỆT ĐỐI KHÔNG gộp nhiều câu hỏi, KHÔNG viết kiểu \"What is the correct answer? (Choose: ...)\", "
        "KHÔNG dùng các từ meta như \"correct answer\"/\"choose\"/\"select the\". "
        "Ví dụ ĐÚNG: \"What does the receptionist offer the guest?\" — Ví dụ SAI: "
        "\"What is the correct answer? (Choose: What does X give? / What is Y?)\".\n"
        " - CHỈ trả về JSON đúng schema dưới đây, KHÔNG kèm bất kỳ chữ nào khác, không markdown, không ```.\n\n"
        f"SCHEMA JSON (bắt buộc bám đúng cấu trúc):\n{schema}"
    )
    user = (
        "[params]\n"
        f"skill={skill}\n"
        f"cert={params.cert}\n"
        f"level_range={params.level_range}\n"
        f"topic={params.topic}\n"
        f"num_questions={params.num_questions}\n"
        f"variation_seed={params.seed}\n"
        "[/params]\n\n"
        f"Sinh bài học {skill_label} cho chủ đề \"{params.topic}\" với đúng "
        f"{params.num_questions} câu hỏi. Dùng variation_seed để tạo nội dung mới lạ, "
        "KHÔNG đưa seed vào kết quả. Trả về DUY NHẤT một object JSON đúng schema."
    )
    return [Message(role="system", content=system), Message(role="user", content=user)]


def build_lesson_prompt(params: LessonParams) -> list[Message]:
    if params.skill == "grammar":
        num = _num_for(params)
        return _grammar_p6_prompt(params, num) if params.part == 6 else _grammar_p5_prompt(params, num)
    return _reading_listening_prompt(params)
