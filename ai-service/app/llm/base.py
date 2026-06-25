from abc import ABC, abstractmethod

from app.schemas import Message


class LLMProvider(ABC):
    """Abstraction over an LLM backend.

    Concrete providers are OpenAI-compatible (vLLM local, Gemini), so a single
    interface fits both — see openai_compatible.OpenAICompatibleProvider.
    """

    name: str

    @abstractmethod
    async def generate(self, messages: list[Message], response_schema: dict | None = None) -> str:
        """Return the assistant reply text for the given chat messages.

        response_schema, when provided, is a JSON Schema the output must conform
        to (grammar-constrained / structured decoding).
        """
        raise NotImplementedError
