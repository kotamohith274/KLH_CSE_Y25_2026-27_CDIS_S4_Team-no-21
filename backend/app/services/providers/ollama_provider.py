"""Ollama local LLM provider adapter."""

from __future__ import annotations

from typing import Optional

import httpx

from app.config import get_settings
from app.services.providers.base import BaseAIProvider, ProviderError, ProviderResult


class OllamaProvider(BaseAIProvider):
    """Communicates with a local or networked Ollama server over HTTP."""

    name = "ollama"
    display_name = "Ollama (Local)"
    is_local = True

    def is_configured(self) -> bool:
        return bool(get_settings().OLLAMA_BASE_URL.strip())

    async def list_models(self) -> tuple[bool, list[str], str]:
        settings = get_settings()
        base_url = settings.OLLAMA_BASE_URL.rstrip("/")
        try:
            async with httpx.AsyncClient(timeout=5.0) as client:
                response = await client.get(f"{base_url}/api/tags")
                response.raise_for_status()
                payload = response.json()
                models = [item["name"] for item in payload.get("models", []) if item.get("name")]
                if not models:
                    models = [settings.OLLAMA_DEFAULT_MODEL]
                    return True, models, "Ollama connected (no pulled models reported; showing default)"
                return True, models, f"Connected ({len(models)} local model(s) available)"
        except httpx.ConnectError:
            return False, [settings.OLLAMA_DEFAULT_MODEL], f"Ollama server unreachable at {base_url}"
        except httpx.TimeoutException:
            return False, [settings.OLLAMA_DEFAULT_MODEL], f"Ollama health check timed out at {base_url}"
        except Exception as exc:
            return False, [settings.OLLAMA_DEFAULT_MODEL], f"Ollama status check error: {exc}"

    async def generate(
        self,
        model: str,
        prompt: str,
        system_prompt: Optional[str] = None,
        temperature: float = 0.7,
        max_tokens: int = 1024,
    ) -> ProviderResult:
        settings = get_settings()
        base_url = settings.OLLAMA_BASE_URL.rstrip("/")
        messages = []
        if system_prompt and system_prompt.strip():
            messages.append({"role": "system", "content": system_prompt.strip()})
        messages.append({"role": "user", "content": prompt})

        payload = {
            "model": model,
            "messages": messages,
            "stream": False,
            "options": {
                "temperature": temperature,
                "num_predict": max_tokens,
            },
        }

        try:
            async with httpx.AsyncClient(timeout=settings.OLLAMA_TIMEOUT_SECONDS) as client:
                response = await client.post(f"{base_url}/api/chat", json=payload)
        except httpx.ConnectError as exc:
            raise ProviderError(
                error_type="ConnectionError",
                message=f"Could not connect to Ollama at {base_url}. Verify Ollama is running.",
            ) from exc
        except httpx.TimeoutException as exc:
            raise ProviderError(
                error_type="TimeoutError",
                message=f"Ollama request timed out after {settings.OLLAMA_TIMEOUT_SECONDS}s.",
            ) from exc
        except httpx.HTTPError as exc:
            raise ProviderError(
                error_type="TransportError",
                message=f"HTTP error communicating with Ollama: {exc}",
            ) from exc

        if response.status_code >= 400:
            error_detail = response.text
            try:
                error_detail = response.json().get("error", error_detail)
            except Exception:
                pass
            error_type = "ModelNotFoundError" if response.status_code == 404 else "ProviderAPIError"
            raise ProviderError(
                error_type=error_type,
                message=f"Ollama returned HTTP {response.status_code}: {error_detail}",
                status_code=response.status_code,
            )

        data = response.json()
        message_obj = data.get("message") or {}
        content = message_obj.get("content") or data.get("response") or ""

        prompt_eval_count = data.get("prompt_eval_count")
        eval_count = data.get("eval_count")
        input_tokens = int(prompt_eval_count) if isinstance(prompt_eval_count, int) else None
        output_tokens = int(eval_count) if isinstance(eval_count, int) else None

        return ProviderResult(
            response_text=content,
            input_tokens=input_tokens,
            output_tokens=output_tokens,
            total_tokens=(
                input_tokens + output_tokens
                if input_tokens is not None and output_tokens is not None
                else None
            ),
            raw_metadata={
                "done": data.get("done"),
                "done_reason": data.get("done_reason"),
                "total_duration_ns": data.get("total_duration"),
                "eval_duration_ns": data.get("eval_duration"),
            },
        )
