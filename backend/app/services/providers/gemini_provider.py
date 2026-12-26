"""Google Gemini API provider adapter."""

from __future__ import annotations

from typing import Optional

import httpx

from app.config import get_settings
from app.services.providers.base import BaseAIProvider, ProviderError, ProviderResult

DEFAULT_GEMINI_MODELS = [
    "gemini-2.5-flash",
    "gemini-2.5-pro",
    "gemini-2.0-flash",
]


class GeminiProvider(BaseAIProvider):
    """Integrates with Google Gemini REST API when GEMINI_API_KEY is configured."""

    name = "gemini"
    display_name = "Google Gemini"
    is_local = False

    def is_configured(self) -> bool:
        return bool(get_settings().GEMINI_API_KEY.strip())

    async def list_models(self) -> tuple[bool, list[str], str]:
        if not self.is_configured():
            return False, DEFAULT_GEMINI_MODELS, "GEMINI_API_KEY not configured in backend/.env"
        return True, DEFAULT_GEMINI_MODELS, "API key configured"

    async def generate(
        self,
        model: str,
        prompt: str,
        system_prompt: Optional[str] = None,
        temperature: float = 0.7,
        max_tokens: int = 1024,
    ) -> ProviderResult:
        settings = get_settings()
        api_key = settings.GEMINI_API_KEY.strip()
        if not api_key:
            raise ProviderError(
                error_type="ConfigurationError",
                message="GEMINI_API_KEY is not configured in backend/.env. Set credentials to invoke Gemini.",
            )

        base_url = settings.GEMINI_BASE_URL.rstrip("/")
        endpoint = f"{base_url}/models/{model}:generateContent"
        headers = {
            "Content-Type": "application/json",
            "x-goog-api-key": api_key,
        }
        body: dict = {
            "contents": [{"role": "user", "parts": [{"text": prompt}]}],
            "generationConfig": {
                "temperature": temperature,
                "maxOutputTokens": max_tokens,
            },
        }
        if system_prompt and system_prompt.strip():
            body["systemInstruction"] = {"parts": [{"text": system_prompt.strip()}]}

        try:
            async with httpx.AsyncClient(timeout=60.0) as client:
                response = await client.post(endpoint, headers=headers, json=body)
        except httpx.TimeoutException as exc:
            raise ProviderError("TimeoutError", "Google Gemini API request timed out.") from exc
        except httpx.HTTPError as exc:
            raise ProviderError("ConnectionError", f"Failed to reach Gemini API: {exc}") from exc

        if response.status_code >= 400:
            err_msg = response.text
            try:
                err_msg = response.json().get("error", {}).get("message", err_msg)
            except Exception:
                pass
            raise ProviderError(
                error_type="AuthenticationError" if response.status_code in (401, 403) else "ProviderAPIError",
                message=f"Gemini API returned HTTP {response.status_code}: {err_msg}",
                status_code=response.status_code,
            )

        data = response.json()
        candidates = data.get("candidates") or []
        parts = []
        if candidates:
            content_parts = (candidates[0].get("content") or {}).get("parts") or []
            parts = [p.get("text", "") for p in content_parts if isinstance(p, dict)]
        text_output = "".join(parts).strip()

        usage = data.get("usageMetadata") or {}
        prompt_tokens = usage.get("promptTokenCount")
        output_tokens = usage.get("candidatesTokenCount")
        total_tokens = usage.get("totalTokenCount")

        return ProviderResult(
            response_text=text_output,
            input_tokens=int(prompt_tokens) if isinstance(prompt_tokens, int) else None,
            output_tokens=int(output_tokens) if isinstance(output_tokens, int) else None,
            total_tokens=int(total_tokens) if isinstance(total_tokens, int) else None,
            raw_metadata={"finish_reason": candidates[0].get("finishReason") if candidates else None},
        )
