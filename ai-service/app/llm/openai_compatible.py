"""OpenAI-compatible LLM provider.

Both the local vLLM server (Qwen2.5-7B-Instruct-AWQ) and Gemini expose an
OpenAI-compatible `/chat/completions` endpoint, so one client shape works for
both — only base_url / model / api_key differ.

NOTE (scaffold): this is a STUB. It reads config and sets up the provider
structure but does NOT call a real model. Replace the body of `generate()`
with the commented `client.chat.completions.create(...)` call once the model
server is reachable.
"""

from app.llm.base import LLMProvider
from app.schemas import Message


class OpenAICompatibleProvider(LLMProvider):
    def __init__(
        self,
        name: str,
        base_url: str,
        model: str,
        api_key: str,
        timeout_ms: int,
    ) -> None:
        self.name = name
        self.base_url = base_url
        self.model = model
        self.api_key = api_key
        self.timeout_ms = timeout_ms
        # Client is created lazily so importing this module never opens a socket.
        self._client = None

    def _get_client(self):
        # from openai import AsyncOpenAI
        #
        # if self._client is None:
        #     self._client = AsyncOpenAI(
        #         base_url=self.base_url,
        #         api_key=self.api_key or "not-needed",  # vLLM ignores the key
        #         timeout=self.timeout_ms / 1000,
        #     )
        # return self._client
        raise NotImplementedError("LLM client not wired yet (scaffold phase).")

    async def generate(self, messages: list[Message]) -> str:
        # --- STUB: no real model call yet ---
        # Real implementation (once the model server is up):
        #
        #   client = self._get_client()
        #   resp = await client.chat.completions.create(
        #       model=self.model,
        #       messages=[m.model_dump() for m in messages],
        #   )
        #   return resp.choices[0].message.content
        #
        last = messages[-1].content if messages else ""
        return f"[mock:{self.name}/{self.model}] reply to: {last!r}"
