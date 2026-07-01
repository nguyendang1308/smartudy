"""LLM gateway: selects a provider from env and falls back to Gemini on error.

Selection (LLM_PROVIDER):
  local  -> primary = local vLLM, fallback = Gemini (if LLM_FALLBACK_PROVIDER set)
  gemini -> primary = Gemini, no fallback

Providers are OpenAI-compatible (see openai_compatible.py).
"""

import logging

from app.config import Settings
from app.llm.base import LLMProvider
from app.llm.openai_compatible import OpenAICompatibleProvider
from app.schemas import Message

logger = logging.getLogger(__name__)


def _build_provider(kind: str, settings: Settings) -> LLMProvider:
    if kind == "mock":
        from app.llm.mock import MockProvider

        return MockProvider()
    if kind == "local":
        return OpenAICompatibleProvider(
            name="local",
            base_url=settings.llm_local_base_url,
            model=settings.llm_local_model,
            api_key=settings.llm_api_key,
            timeout_ms=settings.llm_timeout_ms,
            disable_thinking=settings.llm_disable_thinking,
            force_json=settings.llm_force_json,
        )
    if kind == "gemini":
        # Gemini authenticates with its own key, never the local server's. Don't
        # send chat_template_kwargs (disable_thinking) — that's a vLLM/llama.cpp
        # extra Google rejects. But DO force_json: Gemma 3/4 otherwise emit a
        # <thought> preamble; only response_format=json_schema yields clean JSON.
        return OpenAICompatibleProvider(
            name="gemini",
            base_url=settings.gemini_base_url,
            model=settings.gemini_model,
            api_key=settings.gemini_api_key,
            timeout_ms=settings.llm_timeout_ms,
            force_json=settings.llm_force_json,
        )
    raise ValueError(f"unknown LLM provider: {kind!r}")


class LLMGateway:
    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.primary = _build_provider(settings.llm_provider, settings)

        self.fallback: LLMProvider | None = None
        if settings.llm_provider == "local" and settings.llm_fallback_provider:
            self.fallback = _build_provider(settings.llm_fallback_provider, settings)

    async def generate(self, messages: list[Message], response_schema: dict | None = None) -> dict:
        """Try primary; on failure/timeout, transparently fall back to Gemini."""
        try:
            text = await self.primary.generate(messages, response_schema)
            return {"provider": self.primary.name, "fallback_used": False, "content": text}
        except Exception as exc:  # noqa: BLE001 — gateway degrades gracefully
            logger.warning("primary provider %s failed: %s", self.primary.name, exc)
            if self.fallback is None:
                raise
            text = await self.fallback.generate(messages, response_schema)
            return {"provider": self.fallback.name, "fallback_used": True, "content": text}
