"""Builds the system + user messages for lesson generation."""

from app.lessons.models import LessonParams
from app.schemas import Message

_SKILL_LABEL = {"reading": "Đọc (Reading)", "listening": "Nghe (Listening)"}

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


def _schema_for(skill: str) -> str:
    return _LISTENING_SCHEMA if skill == "listening" else _READING_SCHEMA


def build_lesson_prompt(params: LessonParams) -> list[Message]:
    skill = params.skill
    skill_label = _SKILL_LABEL[skill]
    schema = _schema_for(skill)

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
