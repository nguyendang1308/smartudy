from fastapi import APIRouter

from app.schemas import TTSRequest, TTSResponse

router = APIRouter()


@router.post("/tts", response_model=TTSResponse)
async def tts(req: TTSRequest) -> TTSResponse:
    """Text-to-speech (STUB).

    Real impl will proxy to TTS_BASE_URL (Kokoro on the LLM server).
    """
    return TTSResponse(
        status="ok",
        audio_url=None,
        detail=f"stub tts for {len(req.text)} chars (voice={req.voice})",
    )
