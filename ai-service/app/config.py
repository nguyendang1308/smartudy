from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Runtime config, loaded from the environment / .env."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_env: str = "development"
    ai_port: int = 9000

    # --- LLM gateway (local-first, fallback Gemini) ---
    llm_provider: str = "local"  # "local" | "gemini" | "mock" (local dev, no model server)
    llm_local_base_url: str = "http://localhost:8000/v1"
    llm_local_model: str = "Qwen2.5-7B-Instruct-AWQ"
    llm_fallback_provider: str = "gemini"
    gemini_base_url: str = "https://generativelanguage.googleapis.com/v1beta/openai/"
    gemini_model: str = "gemini-2.0-flash"
    llm_api_key: str = ""
    llm_timeout_ms: int = 20000
    # Turn off the local model's reasoning/<think> stream (Qwen3 etc.) so it
    # emits the answer directly instead of burning the token budget thinking.
    llm_disable_thinking: bool = True
    # Constrain the local model to valid JSON (response_format) to avoid
    # malformed-JSON parse errors.
    llm_force_json: bool = True

    # --- Audio backends (run on the LLM server) ---
    stt_base_url: str = "http://localhost:9001"
    tts_base_url: str = "http://localhost:9002"


@lru_cache
def get_settings() -> Settings:
    return Settings()
