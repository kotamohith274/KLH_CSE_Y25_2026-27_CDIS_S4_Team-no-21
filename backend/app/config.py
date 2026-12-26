"""Application configuration and pricing settings loader."""

from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path
from typing import Any

from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parent.parent
PRICING_CONFIG_PATH = BACKEND_DIR / "pricing_config.json"


class Settings(BaseSettings):
    """Environment-backed application configuration."""

    APP_NAME: str = "CloudLLM Monitor"
    APP_VERSION: str = "1.0.0"
    ENVIRONMENT: str = "development"
    LOG_LEVEL: str = "INFO"

    # MongoDB
    MONGODB_URI: str = "mongodb://localhost:27017"
    MONGODB_DB_NAME: str = "llm_monitoring"
    MONGODB_COLLECTION: str = "call_logs"

    # Ollama
    OLLAMA_BASE_URL: str = "http://localhost:11434"
    OLLAMA_DEFAULT_MODEL: str = "llama3.2:latest"
    OLLAMA_TIMEOUT_SECONDS: float = 120.0

    # Google Gemini (optional)
    GEMINI_API_KEY: str = ""
    GEMINI_BASE_URL: str = "https://generativelanguage.googleapis.com/v1beta"
    GEMINI_DEFAULT_MODEL: str = "gemini-2.5-flash"

    # OpenAI (optional)
    OPENAI_API_KEY: str = ""
    OPENAI_BASE_URL: str = "https://api.openai.com/v1"
    OPENAI_DEFAULT_MODEL: str = "gpt-4o-mini"

    # Privacy & Monitoring
    PROMPT_LOGGING_MODE: str = "preview"  # full | preview | metadata_only
    PROMPT_PREVIEW_LENGTH: int = 240
    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000"

    # AWS Deployment / Optional Integrations
    AWS_REGION: str = "ap-south-1"
    AWS_S3_BUCKET: str = ""
    AWS_S3_PREFIX: str = "cloudllm-monitor/exports/"
    CLOUDWATCH_LOG_GROUP: str = "/cloudllm-monitor/backend"
    CLOUDWATCH_ENABLED: bool = False

    model_config = SettingsConfigDict(
        env_file=str(BACKEND_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]

    def provider_credentials_status(self) -> dict[str, bool]:
        """Return only boolean availability so secrets are never exposed."""
        return {
            "ollama": True,
            "gemini": bool(self.GEMINI_API_KEY and self.GEMINI_API_KEY.strip()),
            "openai": bool(self.OPENAI_API_KEY and self.OPENAI_API_KEY.strip()),
        }


@lru_cache
def get_settings() -> Settings:
    """Return cached Settings instance."""
    return Settings()


def load_pricing_config(path: Path = PRICING_CONFIG_PATH) -> dict[str, Any]:
    """Load provider and model pricing table from JSON configuration."""
    if not path.exists():
        return {
            "currency": "USD",
            "unit": "per_1m_tokens",
            "disclaimer": "Estimated costs from configuration.",
            "providers": {},
        }
    with path.open("r", encoding="utf-8") as fh:
        return json.load(fh)


def save_pricing_config(config_data: dict[str, Any], path: Path = PRICING_CONFIG_PATH) -> None:
    """Persist updated pricing configuration to JSON config file."""
    with path.open("w", encoding="utf-8") as fh:
        json.dump(config_data, fh, indent=2)
