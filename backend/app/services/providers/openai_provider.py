"""OpenAI API provider adapter."""

from __future__ import annotations

from typing import Optional

import httpx

from app.config import get_settings
from app.services.providers.base import BaseAIProvider, ProviderError, ProviderResult

DEFAULT_OPENAI_MODELS = [
    "gpt-4o-mini",
    "gpt-4o",
    "gpt-4.1-mini",
]


class OpenAIProvider(BaseAIProvider):
    """Integrates with OpenAI Chat Completions API when OPENAI_API_KEY is configured."""

    name = "openai"
    display_name = "OpenAI"
    is_local = False

    def is_configured(self) -> bool:
        return bool(get_settings().OPENAI_API_KEY.strip())

    async def list_models(self) -> tuple[bool, list[str], str]:
        if not self.is_configured():
            return False, DEFAULT_OPENAI_MODELS, "OPENAI_API_KEY not configured in backend/.env"
        return True, DEFAULT_OPENAI_MODELS, "API key configured"

    async def generate(
        self,
        model: str,
        prompt: str,
        system_prompt: Optional[str] = None,
        temperature: float = 0.7,
        max_tokens: int = 1024,
    ) -> ProviderResult:
        settings = get_settings()
        api_key = settings.OPENAI_API_KEY.strip()
        if not api_key:
            raise ProviderError(
                error_type="ConfigurationError",
                message="OPENAI_API_KEY is not configured in backend/.env. Set credentials to invoke OpenAI.",
            )

        base_url = settings.OPENAI_BASE_URL.rstrip("/")
        endpoint = f"{base_url}/chat/completions"
        headers = {
            "Content-Type": "application/json",
            "Authorization": f"Bearer {api_key}",
        }
        messages = []
        if system_prompt and system_prompt.strip():
            messages.append({"role": "system", "content": system_prompt.strip()})
        messages.append({"role": "user", "content": prompt})

        payload = {
            "model": model,
            "messages": messages,
            "temperature": temperature,
            "max_tokens": max_tokens,
        }

        try:
            async with httpx.AsyncClient(timeout=60.0) as client:
                response = await client.post(endpoint, headers=headers, json=payload)
        except httpx.TimeoutException as exc:
            raise ProviderError("TimeoutError", "OpenAI API request timed out.") from exc
        except httpx.HTTPError as exc:
            raise ProviderError("ConnectionError", f"Failed to reach OpenAI API: {exc}") from exc

        if response.status_code >= 400:
            err_msg = response.text
            try:
                err_msg = response.json().get("error", {}).get("message", err_msg)
            except Exception:
                pass
            raise ProviderError(
                error_type="AuthenticationError" if response.status_code in (401, 403) else "ProviderAPIError",
                message=f"OpenAI API returned HTTP {response.status_code}: {err_msg}",
                status_code=response.status_code,
            )

        data = response.json()
        choices = data.get("choices") or []
        content = ""
        if choices:
            content = ((choices[0].get("message") or {}).get("content") or "").strip()

        usage = data.get("usage") or {}
        prompt_tokens = usage.get("prompt_tokens")
        completion_tokens = usage.get("completion_tokens")
        total_tokens = usage.get("total_tokens")

        return ProviderResult(
            response_text=content,
            input_tokens=int(prompt_tokens) if isinstance(prompt_tokens, int) else None,
            output_tokens=int(completion_tokens) if isinstance(completion_tokens, int) else None,
            total_tokens=int(total_tokens) if isinstance(total_tokens, int) else None,
            raw_metadata={"finish_reason": choices[0].get("finish_reason") if choices else None},
        )
