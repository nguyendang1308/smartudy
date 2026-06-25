"""OpenAI-compatible LLM provider.

Both the local vLLM server (Qwen2.5-7B-Instruct-AWQ) and Gemini expose an
OpenAI-compatible `/chat/completions` endpoint, so one client shape works for
both — only base_url / model / api_key differ.

Requires a reachable model server (set LLM_LOCAL_BASE_URL / GEMINI_BASE_URL).
For local dev without one, use LLM_PROVIDER=mock (see llm/mock.py).
"""

from app.llm.base import LLMProvider
from app.schemas import Message

# A little randomness so repeated generations with the same params differ.
_TEMPERATURE = 0.8


class OpenAICompatibleProvider(LLMProvider):
    def __init__(
        self,
        name: str,
        base_url: str,
        model: str,
        api_key: str,
        timeout_ms: int,
        disable_thinking: bool = False,
        force_json: bool = False,
    ) -> None:
        self.name = name
        self.base_url = base_url
        self.model = model
        self.api_key = api_key
        self.timeout_ms = timeout_ms
        # Reasoning models (e.g. Qwen3) otherwise spend the whole token budget on
        # a <think> stream and return empty content. Send the template switch to
        # turn it off (llama.cpp / vLLM honor chat_template_kwargs).
        self.disable_thinking = disable_thinking
        # Constrain decoding to syntactically valid JSON (llama.cpp / vLLM build a
        # grammar from response_format) so we never get trailing-comma / truncated
        # parse errors.
        self.force_json = force_json
        # Client is created lazily so importing this module never opens a socket.
        self._client = None

    def _get_client(self):
        from openai import AsyncOpenAI

        if self._client is None:
            self._client = AsyncOpenAI(
                base_url=self.base_url,
                api_key=self.api_key or "not-needed",  # vLLM ignores the key
                timeout=self.timeout_ms / 1000,
            )
        return self._client

    async def generate(self, messages: list[Message], response_schema: dict | None = None) -> str:
        client = self._get_client()
        kwargs = {}
        if self.disable_thinking:
            # extra_body is forwarded verbatim to the server's request body.
            kwargs["extra_body"] = {"chat_template_kwargs": {"enable_thinking": False}}
        if self.force_json:
            if response_schema is not None:
                # Constrain to the exact schema (correct fields + valid syntax).
                kwargs["response_format"] = {
                    "type": "json_schema",
                    "json_schema": {"name": "lesson", "strict": True, "schema": response_schema},
                }
            else:
                kwargs["response_format"] = {"type": "json_object"}
        resp = await client.chat.completions.create(
            model=self.model,
            messages=[{"role": m.role, "content": m.content} for m in messages],
            temperature=_TEMPERATURE,
            **kwargs,
        )
        return resp.choices[0].message.content or ""
