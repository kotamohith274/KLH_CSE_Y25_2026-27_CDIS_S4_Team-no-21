"""Provider interface, normalized results, and error types."""

from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import Any, Optional


@dataclass
class ProviderResult:
    """Normalized response returned by any Generative AI provider adapter."""

    response_text: str
    input_tokens: Optional[int] = None
    output_tokens: Optional[int] = None
    total_tokens: Optional[int] = None
    raw_metadata: dict[str, Any] = field(default_factory=dict)


class ProviderError(Exception):
    """Structured exception raised when a provider invocation fails."""

    def __init__(
        self,
        error_type: str,
        message: str,
        status_code: Optional[int] = None,
    ) -> None:
        super().__init__(message)
        self.error_type = error_type
        self.message = message
        self.status_code = status_code


class BaseAIProvider(ABC):
    """Abstract base class implemented by Ollama, Gemini, and OpenAI providers."""

    name: str
    display_name: str
    is_local: bool

    @abstractmethod
    def is_configured(self) -> bool:
        """Return True if the provider has required runtime configuration/credentials."""

    @abstractmethod
    async def list_models(self) -> tuple[bool, list[str], str]:
        """Return (reachable, model_names, status_message)."""

    @abstractmethod
    async def generate(
        self,
        model: str,
        prompt: str,
        system_prompt: Optional[str] = None,
        temperature: float = 0.7,
        max_tokens: int = 1024,
    ) -> ProviderResult:
        """Invoke the provider and return normalized response + token usage."""
