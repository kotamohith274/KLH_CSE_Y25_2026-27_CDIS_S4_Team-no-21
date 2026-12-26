"""AI Gateway orchestrating provider dispatch, monitoring capture, and persistence."""

from __future__ import annotations

import time
from datetime import datetime, timezone
from uuid import uuid4

from app.config import get_settings
from app.models.schemas import (
    CallLogDocument,
    PlaygroundRequest,
    PlaygroundResponse,
    ProviderModelInfo,
)
from app.services.monitoring.cost_calculator import calculate_estimated_cost, resolve_model_pricing
from app.services.monitoring.logger import persist_call_log, sanitize_prompt_for_storage
from app.services.monitoring.token_estimator import resolve_token_counts
from app.services.providers.base import BaseAIProvider, ProviderError
from app.services.providers.gemini_provider import GeminiProvider
from app.services.providers.ollama_provider import OllamaProvider
from app.services.providers.openai_provider import OpenAIProvider

PROVIDER_REGISTRY: dict[str, BaseAIProvider] = {
    "ollama": OllamaProvider(),
    "gemini": GeminiProvider(),
    "openai": OpenAIProvider(),
}


async def get_providers_catalog() -> list[ProviderModelInfo]:
    """Inspect all registered providers and list their available models and readiness."""
    settings = get_settings()
    defaults = {
        "ollama": settings.OLLAMA_DEFAULT_MODEL,
        "gemini": settings.GEMINI_DEFAULT_MODEL,
        "openai": settings.OPENAI_DEFAULT_MODEL,
    }
    catalog: list[ProviderModelInfo] = []
    for key in ("ollama", "gemini", "openai"):
        provider = PROVIDER_REGISTRY[key]
        reachable, models, status_message = await provider.list_models()
        catalog.append(
            ProviderModelInfo(
                provider=key,  # type: ignore[arg-type]
                display_name=provider.display_name,
                configured=provider.is_configured(),
                reachable=reachable,
                is_local=provider.is_local,
                status_message=status_message,
                models=models,
                default_model=defaults[key],
            )
        )
    return catalog


async def execute_monitored_request(req: PlaygroundRequest) -> PlaygroundResponse:
    """Run a prompt through the target AI provider and log full telemetry to MongoDB."""
    provider = PROVIDER_REGISTRY.get(req.provider)
    if provider is None:
        raise ProviderError("ValidationError", f"Unsupported provider '{req.provider}'.")

    request_id = str(uuid4())
    timestamp = datetime.now(timezone.utc)
    prompt_meta = sanitize_prompt_for_storage(req.prompt)
    start_time = time.perf_counter()

    try:
        result = await provider.generate(
            model=req.model,
            prompt=req.prompt,
            system_prompt=req.system_prompt,
            temperature=req.temperature,
            max_tokens=req.max_tokens,
        )
        latency_ms = round((time.perf_counter() - start_time) * 1000.0, 2)
        token_metrics = resolve_token_counts(
            prompt_text=req.prompt,
            response_text=result.response_text,
            provider_input_tokens=result.input_tokens,
            provider_output_tokens=result.output_tokens,
            provider_total_tokens=result.total_tokens,
        )
        cost_metrics = calculate_estimated_cost(
            provider=req.provider,
            model=req.model,
            input_tokens=token_metrics.input_tokens,
            output_tokens=token_metrics.output_tokens,
        )

        response_preview = (
            result.response_text[:300] + ("..." if len(result.response_text) > 300 else "")
            if result.response_text
            else None
        )

        doc = CallLogDocument(
            request_id=request_id,
            provider=req.provider,
            model=req.model,
            prompt_logging_mode=prompt_meta["prompt_logging_mode"],
            prompt_text=prompt_meta["prompt_text"],
            prompt_preview=prompt_meta["prompt_preview"],
            prompt_sha256=prompt_meta["prompt_sha256"],
            prompt_chars=prompt_meta["prompt_chars"],
            response_preview=response_preview,
            input_tokens=token_metrics.input_tokens,
            output_tokens=token_metrics.output_tokens,
            total_tokens=token_metrics.total_tokens,
            tokens_estimated=token_metrics.tokens_estimated,
            token_source=token_metrics.token_source,
            token_estimation_method=token_metrics.token_estimation_method,
            latency_ms=latency_ms,
            estimated_cost=cost_metrics.estimated_cost,
            currency=cost_metrics.currency,
            cost_is_estimated=cost_metrics.cost_is_estimated,
            is_local_inference=cost_metrics.is_local_inference,
            billing_note=cost_metrics.billing_note,
            status="success",
            error_message=None,
            error_type=None,
            timestamp=timestamp,
        )
        persist_call_log(doc)

        return PlaygroundResponse(
            request_id=request_id,
            provider=req.provider,
            model=req.model,
            status="success",
            response_text=result.response_text,
            input_tokens=token_metrics.input_tokens,
            output_tokens=token_metrics.output_tokens,
            total_tokens=token_metrics.total_tokens,
            tokens_estimated=token_metrics.tokens_estimated,
            token_source=token_metrics.token_source,
            token_estimation_method=token_metrics.token_estimation_method,
            latency_ms=latency_ms,
            estimated_cost=cost_metrics.estimated_cost,
            currency=cost_metrics.currency,
            cost_is_estimated=cost_metrics.cost_is_estimated,
            is_local_inference=cost_metrics.is_local_inference,
            billing_note=cost_metrics.billing_note,
            timestamp=timestamp,
        )

    except ProviderError as exc:
        latency_ms = round((time.perf_counter() - start_time) * 1000.0, 2)
        rates = resolve_model_pricing(req.provider, req.model)
        doc = CallLogDocument(
            request_id=request_id,
            provider=req.provider,
            model=req.model,
            prompt_logging_mode=prompt_meta["prompt_logging_mode"],
            prompt_text=prompt_meta["prompt_text"],
            prompt_preview=prompt_meta["prompt_preview"],
            prompt_sha256=prompt_meta["prompt_sha256"],
            prompt_chars=prompt_meta["prompt_chars"],
            response_preview=None,
            input_tokens=0,
            output_tokens=0,
            total_tokens=0,
            tokens_estimated=False,
            token_source="provider",
            token_estimation_method=None,
            latency_ms=latency_ms,
            estimated_cost=0.0,
            currency=rates["currency"],
            cost_is_estimated=True,
            is_local_inference=rates["is_local"],
            billing_note=rates["billing_note"],
            status="error",
            error_message=exc.message,
            error_type=exc.error_type,
            timestamp=timestamp,
        )
        persist_call_log(doc)

        return PlaygroundResponse(
            request_id=request_id,
            provider=req.provider,
            model=req.model,
            status="error",
            response_text=None,
            error_message=exc.message,
            error_type=exc.error_type,
            input_tokens=0,
            output_tokens=0,
            total_tokens=0,
            tokens_estimated=False,
            token_source="provider",
            token_estimation_method=None,
            latency_ms=latency_ms,
            estimated_cost=0.0,
            currency=rates["currency"],
            cost_is_estimated=True,
            is_local_inference=rates["is_local"],
            billing_note=rates["billing_note"],
            timestamp=timestamp,
        )

    except Exception as exc:
        latency_ms = round((time.perf_counter() - start_time) * 1000.0, 2)
        rates = resolve_model_pricing(req.provider, req.model)
        err_msg = f"Unexpected gateway error: {exc}"
        doc = CallLogDocument(
            request_id=request_id,
            provider=req.provider,
            model=req.model,
            prompt_logging_mode=prompt_meta["prompt_logging_mode"],
            prompt_text=prompt_meta["prompt_text"],
            prompt_preview=prompt_meta["prompt_preview"],
            prompt_sha256=prompt_meta["prompt_sha256"],
            prompt_chars=prompt_meta["prompt_chars"],
            response_preview=None,
            input_tokens=0,
            output_tokens=0,
            total_tokens=0,
            tokens_estimated=False,
            token_source="provider",
            token_estimation_method=None,
            latency_ms=latency_ms,
            estimated_cost=0.0,
            currency=rates["currency"],
            cost_is_estimated=True,
            is_local_inference=rates["is_local"],
            billing_note=rates["billing_note"],
            status="error",
            error_message=err_msg,
            error_type=type(exc).__name__,
            timestamp=timestamp,
        )
        persist_call_log(doc)

        return PlaygroundResponse(
            request_id=request_id,
            provider=req.provider,
            model=req.model,
            status="error",
            response_text=None,
            error_message=err_msg,
            error_type=type(exc).__name__,
            input_tokens=0,
            output_tokens=0,
            total_tokens=0,
            tokens_estimated=False,
            token_source="provider",
            token_estimation_method=None,
            latency_ms=latency_ms,
            estimated_cost=0.0,
            currency=rates["currency"],
            cost_is_estimated=True,
            is_local_inference=rates["is_local"],
            billing_note=rates["billing_note"],
            timestamp=timestamp,
        )
