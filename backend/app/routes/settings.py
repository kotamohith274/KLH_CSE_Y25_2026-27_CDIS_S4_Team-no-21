"""Runtime pricing, prompt privacy, and deployment settings endpoints."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter

from app.config import get_settings, load_pricing_config
from app.database import mongo_manager
from app.models.schemas import MonitoringSettingsUpdate, PricingUpdatePayload
from app.services.monitoring.cost_calculator import get_effective_pricing_config
from app.services.monitoring.logger import get_runtime_prompt_settings

router = APIRouter(prefix="/api/settings", tags=["Settings"])


@router.get("")
def get_system_settings() -> dict[str, Any]:
    """Return safe configuration, pricing table, prompt logging policy, and integration readiness."""
    settings = get_settings()
    prompt_mode, preview_len = get_runtime_prompt_settings()
    pricing = get_effective_pricing_config()

    return {
        "app_name": settings.APP_NAME,
        "environment": settings.ENVIRONMENT,
        "monitoring": {
            "prompt_logging_mode": prompt_mode,
            "prompt_preview_length": preview_len,
        },
        "pricing": pricing,
        "providers": {
            "ollama": {
                "configured": True,
                "base_url": settings.OLLAMA_BASE_URL,
                "default_model": settings.OLLAMA_DEFAULT_MODEL,
                "auth_mode": "Local HTTP (no API key required)",
            },
            "gemini": {
                "configured": bool(settings.GEMINI_API_KEY.strip()),
                "default_model": settings.GEMINI_DEFAULT_MODEL,
                "auth_mode": "Backend .env GEMINI_API_KEY (never exposed to browser)",
            },
            "openai": {
                "configured": bool(settings.OPENAI_API_KEY.strip()),
                "default_model": settings.OPENAI_DEFAULT_MODEL,
                "auth_mode": "Backend .env OPENAI_API_KEY (never exposed to browser)",
            },
        },
        "aws": {
            "region": settings.AWS_REGION,
            "s3_bucket_configured": bool(settings.AWS_S3_BUCKET.strip()),
            "s3_bucket": settings.AWS_S3_BUCKET or None,
            "s3_prefix": settings.AWS_S3_PREFIX,
            "cloudwatch_enabled": settings.CLOUDWATCH_ENABLED,
            "cloudwatch_log_group": settings.CLOUDWATCH_LOG_GROUP,
        },
        "database": {
            "database_name": settings.MONGODB_DB_NAME,
            "collection_name": settings.MONGODB_COLLECTION,
        },
    }


@router.put("/monitoring")
def update_monitoring_settings(payload: MonitoringSettingsUpdate) -> dict[str, Any]:
    """Persist prompt privacy logging settings in MongoDB."""
    col = mongo_manager.get_settings_collection()
    col.update_one(
        {"_id": "monitoring_settings"},
        {
            "$set": {
                "prompt_logging_mode": payload.prompt_logging_mode,
                "prompt_preview_length": payload.prompt_preview_length,
                "updated_at": datetime.now(timezone.utc),
            }
        },
        upsert=True,
    )
    return {
        "status": "updated",
        "prompt_logging_mode": payload.prompt_logging_mode,
        "prompt_preview_length": payload.prompt_preview_length,
    }


@router.put("/pricing")
def update_model_pricing(payload: PricingUpdatePayload) -> dict[str, Any]:
    """Update configurable input/output price per 1M tokens for a provider model."""
    col = mongo_manager.get_settings_collection()
    existing = col.find_one({"_id": "pricing_overrides"}, {"_id": 0}) or {"providers": {}}
    providers = existing.get("providers", {})
    provider_entry = providers.setdefault(payload.provider, {"models": {}})
    provider_entry.setdefault("models", {})[payload.model] = {
        "input_price_per_1m": payload.input_price_per_1m,
        "output_price_per_1m": payload.output_price_per_1m,
    }

    col.update_one(
        {"_id": "pricing_overrides"},
        {"$set": {"providers": providers, "updated_at": datetime.now(timezone.utc)}},
        upsert=True,
    )
    return {
        "status": "updated",
        "provider": payload.provider,
        "model": payload.model,
        "pricing": get_effective_pricing_config(),
    }


@router.post("/pricing/reset")
def reset_pricing_to_defaults() -> dict[str, Any]:
    """Remove runtime MongoDB pricing overrides and restore pricing_config.json defaults."""
    col = mongo_manager.get_settings_collection()
    col.delete_one({"_id": "pricing_overrides"})
    return {
        "status": "reset",
        "pricing": load_pricing_config(),
    }
