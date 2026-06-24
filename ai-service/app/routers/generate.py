from fastapi import APIRouter, Depends

from app.config import Settings, get_settings
from app.llm.gateway import LLMGateway
from app.schemas import GenerateRequest, GenerateResponse

router = APIRouter()


@router.post("/generate", response_model=GenerateResponse)
async def generate(
    req: GenerateRequest,
    settings: Settings = Depends(get_settings),
) -> GenerateResponse:
    """LLM chat completion (STUB — returns a mock reply via the gateway)."""
    gateway = LLMGateway(settings)
    result = await gateway.generate(req.messages)
    return GenerateResponse(**result)
