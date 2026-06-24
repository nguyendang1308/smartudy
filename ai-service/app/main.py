"""Smartudy AI service — gateway only.

This FastAPI app is a thin GATEWAY. The heavy models run on a separate LLM
server (~15GB VRAM):
  - LLM:  Qwen2.5-7B-Instruct-AWQ served by vLLM (OpenAI-compatible API)
  - STT:  faster-whisper
  - TTS:  Kokoro

This service does not load any model itself; it routes requests to those
backends (and, for the scaffold phase, returns mock responses).
"""

from fastapi import FastAPI

from app.routers import generate, health, stt, tts

app = FastAPI(title="Smartudy AI Service", version="0.1.0")

app.include_router(health.router, tags=["health"])
app.include_router(generate.router, tags=["llm"])
app.include_router(tts.router, tags=["audio"])
app.include_router(stt.router, tags=["audio"])
