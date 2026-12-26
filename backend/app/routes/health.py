"""Health and connectivity check endpoints."""

from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter

from app.config import get_settings
from app.database import mongo_manager
from app.services.providers.ollama_provider import OllamaProvider

router = APIRouter(prefix="/api/health", tags=["Health"])


@router.get("")
async def health_check() -> dict:
    """Return service health, MongoDB status, Ollama reachability, and configured providers."""
    settings = get_settings()
    mongo_ok, mongo_err = mongo_manager.ping()

    ollama = OllamaProvider()
    ollama_ok, ollama_models, ollama_msg = await ollama.list_models()

    return {
        "status": "healthy" if mongo_ok else "degraded",
        "app_name": settings.APP_NAME,
        "version": settings.APP_VERSION,
        "environment": settings.ENVIRONMENT,
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "services": {
            "mongodb": {
                "connected": mongo_ok,
                "database": settings.MONGODB_DB_NAME,
                "collection": settings.MONGODB_COLLECTION,
                "error": mongo_err,
            },
            "ollama": {
                "reachable": ollama_ok,
                "base_url": settings.OLLAMA_BASE_URL,
                "models": ollama_models,
                "message": ollama_msg,
            },
        },
        "providers_configured": settings.provider_credentials_status(),
    }
