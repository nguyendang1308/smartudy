from pydantic import BaseModel, Field


class Message(BaseModel):
    role: str = Field(..., examples=["system", "user", "assistant"])
    content: str


class GenerateRequest(BaseModel):
    messages: list[Message]


class GenerateResponse(BaseModel):
    provider: str
    fallback_used: bool
    content: str


class TTSRequest(BaseModel):
    text: str
    voice: str | None = None


class TTSResponse(BaseModel):
    status: str
    audio_url: str | None = None
    detail: str


class STTRequest(BaseModel):
    audio_url: str | None = None


class STTResponse(BaseModel):
    status: str
    text: str
    detail: str
