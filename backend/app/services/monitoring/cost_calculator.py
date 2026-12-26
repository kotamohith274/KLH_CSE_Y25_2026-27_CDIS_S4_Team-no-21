"""Configurable API cost estimation calculator."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

from app.config import load_pricing_config
from app.database import mongo_manager


@dataclass(frozen=True)
class CostEstimateResult:
    """Estimated API cost and billing metadata."""

    estimated_cost: float
    currency: str
    cost_is_estimated: bool
    is_local_inference: bool
    input_price_per_1m: float
    output_price_per_1m: float
    billing_note: str


def get_effective_pricing_config() -> dict[str, Any]:
    """Load baseline pricing_config.json merged with any MongoDB overrides."""
    config = load_pricing_config()
    try:
        settings_col = mongo_manager.get_settings_collection()
        override = settings_col.find_one({"_id": "pricing_overrides"}, {"_id": 0})
        if override and isinstance(override.get("providers"), dict):
            for provider, p_data in override["providers"].items():
                if provider not in config.setdefault("providers", {}):
                    config["providers"][provider] = p_data
                    continue
                base_models = config["providers"][provider].setdefault("models", {})
                for model_name, rates in p_data.get("models", {}).items():
                    base_models[model_name] = rates
    except Exception:
        # Keep baseline file config if MongoDB is temporarily unavailable (e.g. unit tests)
        pass
    return config


def resolve_model_pricing(provider: str, model: str, pricing_config: dict[str, Any] | None = None) -> dict[str, Any]:
    """Look up input/output per-1M pricing for a provider/model pair."""
    cfg = pricing_config or get_effective_pricing_config()
    providers = cfg.get("providers", {})
    provider_cfg = providers.get(provider, {})
    models_cfg = provider_cfg.get("models", {})

    # Exact match, prefix match (e.g. llama3.2:latest -> llama3.2), or provider default
    model_rates = models_cfg.get(model)
    if model_rates is None:
        base_name = model.split(":")[0]
        model_rates = models_cfg.get(base_name)
    if model_rates is None:
        model_rates = models_cfg.get("default", {"input_price_per_1m": 0.0, "output_price_per_1m": 0.0})

    is_local = bool(provider_cfg.get("is_local", provider == "ollama"))
    default_note = (
        "Local inference incurs $0.00 API cost; local hardware, RAM/GPU, and power costs still apply."
        if is_local
        else "Estimated from configurable rates; not an official provider billing invoice."
    )
    return {
        "currency": cfg.get("currency", "USD"),
        "is_local": is_local,
        "billing_note": provider_cfg.get("billing_note", default_note),
        "input_price_per_1m": float(model_rates.get("input_price_per_1m", 0.0)),
        "output_price_per_1m": float(model_rates.get("output_price_per_1m", 0.0)),
    }


def calculate_estimated_cost(
    provider: str,
    model: str,
    input_tokens: int,
    output_tokens: int,
    pricing_config: dict[str, Any] | None = None,
) -> CostEstimateResult:
    """Compute Estimated Cost = (Input Tokens * Input Price + Output Tokens * Output Price) / 1,000,000."""
    rates = resolve_model_pricing(provider, model, pricing_config=pricing_config)
    input_price = rates["input_price_per_1m"]
    output_price = rates["output_price_per_1m"]

    raw_cost = ((max(0, input_tokens) * input_price) + (max(0, output_tokens) * output_price)) / 1_000_000.0
    return CostEstimateResult(
        estimated_cost=round(raw_cost, 8),
        currency=rates["currency"],
        cost_is_estimated=True,
        is_local_inference=rates["is_local"],
        input_price_per_1m=input_price,
        output_price_per_1m=output_price,
        billing_note=rates["billing_note"],
    )
