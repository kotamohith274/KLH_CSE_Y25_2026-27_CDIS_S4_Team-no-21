"""Pydantic request, response, and MongoDB document schemas."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Literal, Optional

from pydantic import BaseModel, Field

ProviderName = Literal["ollama", "gemini", "openai"]
RequestStatus = Literal["success", "error"]
PromptLoggingMode = Literal["full", "preview", "metadata_only"]


class PlaygroundRequest(BaseModel):
    """Input payload for running a prompt through the AI Gateway."""

    provider: ProviderName = Field(..., description="Target Generative AI provider")
    model: str = Field(..., min_length=1, max_length=128, description="Model identifier")
    prompt: str = Field(..., min_length=1, max_length=32000, description="User prompt text")
    system_prompt: Optional[str] = Field(default=None, max_length=4000)
    temperature: float = Field(default=0.7, ge=0.0, le=2.0)
    max_tokens: int = Field(default=1024, ge=1, le=8192)


class CallLogDocument(BaseModel):
    """Schema matching documents stored in MongoDB llm_monitoring.call_logs."""

    request_id: str
    provider: ProviderName
    model: str
    prompt_logging_mode: PromptLoggingMode
    prompt_text: Optional[str] = None
    prompt_preview: Optional[str] = None
    prompt_sha256: str
    prompt_chars: int
    response_preview: Optional[str] = None
    input_tokens: int = Field(ge=0)
    output_tokens: int = Field(ge=0)
    total_tokens: int = Field(ge=0)
    tokens_estimated: bool
    token_source: Literal["provider", "estimated"]
    token_estimation_method: Optional[str] = None
    latency_ms: float = Field(ge=0.0)
    estimated_cost: float = Field(ge=0.0)
    currency: str = "USD"
    cost_is_estimated: bool = True
    is_local_inference: bool = False
    billing_note: str
    status: RequestStatus
    error_message: Optional[str] = None
    error_type: Optional[str] = None
    timestamp: datetime


class PlaygroundResponse(BaseModel):
    """Response returned to the AI Playground UI."""

    request_id: str
    provider: ProviderName
    model: str
    status: RequestStatus
    response_text: Optional[str] = None
    error_message: Optional[str] = None
    error_type: Optional[str] = None
    input_tokens: int
    output_tokens: int
    total_tokens: int
    tokens_estimated: bool
    token_source: Literal["provider", "estimated"]
    token_estimation_method: Optional[str] = None
    latency_ms: float
    estimated_cost: float
    currency: str = "USD"
    cost_is_estimated: bool = True
    is_local_inference: bool = False
    billing_note: str
    timestamp: datetime


class ProviderModelInfo(BaseModel):
    """Information about a provider and its available models."""

    provider: ProviderName
    display_name: str
    configured: bool
    reachable: bool
    is_local: bool
    status_message: str
    models: list[str]
    default_model: str


class PricingRate(BaseModel):
    """Editable token pricing rate per 1 million tokens."""

    input_price_per_1m: float = Field(ge=0.0)
    output_price_per_1m: float = Field(ge=0.0)


class PricingUpdatePayload(BaseModel):
    """Payload to update pricing for a specific provider and model."""

    provider: ProviderName
    model: str = Field(..., min_length=1, max_length=128)
    input_price_per_1m: float = Field(ge=0.0, le=10000.0)
    output_price_per_1m: float = Field(ge=0.0, le=10000.0)


class MonitoringSettingsUpdate(BaseModel):
    """Runtime settings update payload."""

    prompt_logging_mode: PromptLoggingMode
    prompt_preview_length: int = Field(default=240, ge=32, le=2000)


class LogsListResponse(BaseModel):
    """Paginated request history response."""

    total: int
    page: int
    page_size: int
    items: list[dict[str, Any]]
