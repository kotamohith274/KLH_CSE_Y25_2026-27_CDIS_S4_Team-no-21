"""Unit tests for token estimation and configurable cost calculation."""

from app.services.monitoring.cost_calculator import calculate_estimated_cost
from app.services.monitoring.token_estimator import estimate_tokens, resolve_token_counts


def test_estimate_tokens_basic():
    assert estimate_tokens("") == 0
    assert estimate_tokens("   ") == 0
    assert estimate_tokens("abcd") == 1
    assert estimate_tokens("hello world") == 3  # ceil(11 / 4)


def test_resolve_token_counts_prefers_provider_metadata():
    res = resolve_token_counts(
        prompt_text="Explain cloud observability.",
        response_text="Cloud observability tracks metrics, logs, and traces.",
        provider_input_tokens=12,
        provider_output_tokens=18,
    )
    assert res.input_tokens == 12
    assert res.output_tokens == 18
    assert res.total_tokens == 30
    assert res.tokens_estimated is False
    assert res.token_source == "provider"
    assert res.token_estimation_method is None


def test_resolve_token_counts_falls_back_to_documented_estimation():
    res = resolve_token_counts(
        prompt_text="12345678",
        response_text="123456789012",
        provider_input_tokens=None,
        provider_output_tokens=None,
    )
    assert res.input_tokens == 2
    assert res.output_tokens == 3
    assert res.total_tokens == 5
    assert res.tokens_estimated is True
    assert res.token_source == "estimated"
    assert res.token_estimation_method == "chars_div_4_ceil"


def test_calculate_estimated_cost_formula():
    sample_cfg = {
        "currency": "USD",
        "providers": {
            "ollama": {
                "is_local": True,
                "billing_note": "Local $0 API cost",
                "models": {"llama3.2:latest": {"input_price_per_1m": 0.0, "output_price_per_1m": 0.0}},
            },
            "openai": {
                "is_local": False,
                "billing_note": "Estimated rate",
                "models": {"gpt-4o-mini": {"input_price_per_1m": 0.15, "output_price_per_1m": 0.60}},
            },
        },
    }

    ollama_cost = calculate_estimated_cost("ollama", "llama3.2:latest", 1500, 500, pricing_config=sample_cfg)
    assert ollama_cost.estimated_cost == 0.0
    assert ollama_cost.is_local_inference is True
    assert ollama_cost.cost_is_estimated is True

    openai_cost = calculate_estimated_cost("openai", "gpt-4o-mini", 2000, 1000, pricing_config=sample_cfg)
    # (2000 * 0.15 + 1000 * 0.60) / 1_000_000 = 0.0009
    assert openai_cost.estimated_cost == 0.0009
    assert openai_cost.is_local_inference is False
