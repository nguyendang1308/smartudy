from fastapi import APIRouter

from app.schemas import STTRequest, STTResponse

router = APIRouter()


@router.post("/stt", response_model=STTResponse)
async def stt(req: STTRequest) -> STTResponse:
    """Speech-to-text (STUB).

    Real impl will proxy to STT_BASE_URL (faster-whisper on the LLM server).
    """
    return STTResponse(
        status="ok",
        text="[mock transcription]",
        detail=f"stub stt (audio_url={req.audio_url})",
    )
