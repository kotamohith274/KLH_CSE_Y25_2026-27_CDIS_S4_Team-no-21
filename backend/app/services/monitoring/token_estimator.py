"""Token counting and documented fallback estimation utilities."""

from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Literal, Optional

ESTIMATION_METHOD = "chars_div_4_ceil"


@dataclass(frozen=True)
class TokenCountResult:
    """Resolved token metrics with explicit provenance."""

    input_tokens: int
    output_tokens: int
    total_tokens: int
    tokens_estimated: bool
    token_source: Literal["provider", "estimated"]
    token_estimation_method: Optional[str]


def estimate_tokens(text: Optional[str]) -> int:
    """Estimate token count using the standard ~4 characters per token heuristic.

    Returns 0 for empty/whitespace-only text and ceil(len(text) / 4) otherwise.
    """
    if not text or not text.strip():
        return 0
    return max(1, math.ceil(len(text) / 4))


def resolve_token_counts(
    prompt_text: str,
    response_text: Optional[str],
    provider_input_tokens: Optional[int],
    provider_output_tokens: Optional[int],
    provider_total_tokens: Optional[int] = None,
) -> TokenCountResult:
    """Prefer real provider token counts; fall back to documented estimation if absent."""
    has_input = provider_input_tokens is not None
    has_output = provider_output_tokens is not None

    if has_input and has_output:
        inp = max(0, int(provider_input_tokens))
        out = max(0, int(provider_output_tokens))
        total = max(0, int(provider_total_tokens)) if provider_total_tokens is not None else (inp + out)
        return TokenCountResult(
            input_tokens=inp,
            output_tokens=out,
            total_tokens=total,
            tokens_estimated=False,
            token_source="provider",
            token_estimation_method=None,
        )

    inp = max(0, int(provider_input_tokens)) if has_input else estimate_tokens(prompt_text)
    out = max(0, int(provider_output_tokens)) if has_output else estimate_tokens(response_text)
    total = inp + out

    return TokenCountResult(
        input_tokens=inp,
        output_tokens=out,
        total_tokens=total,
        tokens_estimated=True,
        token_source="estimated",
        token_estimation_method=ESTIMATION_METHOD,
    )
