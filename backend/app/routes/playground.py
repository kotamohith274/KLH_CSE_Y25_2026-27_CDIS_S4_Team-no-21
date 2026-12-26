"""AI Playground endpoints for listing providers/models and executing monitored prompts."""

from __future__ import annotations

from fastapi import APIRouter

from app.models.schemas import PlaygroundRequest, PlaygroundResponse, ProviderModelInfo
from app.services.providers.gateway import execute_monitored_request, get_providers_catalog

router = APIRouter(prefix="/api/playground", tags=["AI Playground"])


@router.get("/providers", response_model=list[ProviderModelInfo])
async def list_providers() -> list[ProviderModelInfo]:
    """List supported AI providers, live Ollama models, and configuration status."""
    return await get_providers_catalog()


@router.post("/run", response_model=PlaygroundResponse)
async def run_playground_prompt(payload: PlaygroundRequest) -> PlaygroundResponse:
    """Execute a prompt via the AI Gateway and log telemetry to MongoDB."""
    return await execute_monitored_request(payload)
