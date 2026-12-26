"""Request monitoring logger, privacy-aware prompt sanitizer, and CloudWatch-ready JSON logging."""

from __future__ import annotations

import hashlib
import json
import logging
from datetime import datetime, timezone
from typing import Any, Optional

from pymongo.errors import PyMongoError

from app.config import get_settings
from app.database import mongo_manager
from app.models.schemas import CallLogDocument, PromptLoggingMode


class CloudWatchJsonFormatter(logging.Formatter):
    """Structured JSON formatter compatible with AWS CloudWatch Logs."""

    def format(self, record: logging.LogRecord) -> str:
        payload = {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage(),
        }
        if record.exc_info:
            payload["exception"] = self.formatException(record.exc_info)
        return json.dumps(payload)


def configure_logging() -> None:
    """Configure application logging (structured JSON when CloudWatch mode is enabled)."""
    settings = get_settings()
    level = getattr(logging, settings.LOG_LEVEL.upper(), logging.INFO)
    root_logger = logging.getLogger()
    root_logger.setLevel(level)

    if not root_logger.handlers:
        handler = logging.StreamHandler()
        if settings.CLOUDWATCH_ENABLED:
            handler.setFormatter(CloudWatchJsonFormatter())
        else:
            handler.setFormatter(
                logging.Formatter("%(asctime)s | %(levelname)s | %(name)s | %(message)s")
            )
        root_logger.addHandler(handler)


def get_runtime_prompt_settings() -> tuple[PromptLoggingMode, int]:
    """Read prompt logging mode from MongoDB overrides or fallback to env settings."""
    settings = get_settings()
    mode = settings.PROMPT_LOGGING_MODE
    preview_len = settings.PROMPT_PREVIEW_LENGTH
    try:
        col = mongo_manager.get_settings_collection()
        doc = col.find_one({"_id": "monitoring_settings"}, {"_id": 0})
        if doc:
            if doc.get("prompt_logging_mode") in ("full", "preview", "metadata_only"):
                mode = doc["prompt_logging_mode"]
            if isinstance(doc.get("prompt_preview_length"), int):
                preview_len = doc["prompt_preview_length"]
    except Exception:
        pass
    if mode not in ("full", "preview", "metadata_only"):
        mode = "preview"
    return mode, preview_len  # type: ignore[return-value]


def sanitize_prompt_for_storage(prompt: str) -> dict[str, Any]:
    """Apply configured privacy rules before writing prompt metadata to MongoDB."""
    mode, preview_len = get_runtime_prompt_settings()
    prompt_sha256 = hashlib.sha256(prompt.encode("utf-8")).hexdigest()
    prompt_chars = len(prompt)

    prompt_text: Optional[str] = None
    prompt_preview: Optional[str] = None

    if mode == "full":
        prompt_text = prompt
        prompt_preview = prompt[:preview_len] + ("..." if prompt_chars > preview_len else "")
    elif mode == "preview":
        prompt_preview = prompt[:preview_len] + ("..." if prompt_chars > preview_len else "")
    # metadata_only stores neither full prompt nor preview, only sha256 + length

    return {
        "prompt_logging_mode": mode,
        "prompt_text": prompt_text,
        "prompt_preview": prompt_preview,
        "prompt_sha256": prompt_sha256,
        "prompt_chars": prompt_chars,
    }


def persist_call_log(doc: CallLogDocument) -> tuple[bool, Optional[str]]:
    """Insert a call log document into MongoDB llm_monitoring.call_logs."""
    logger = logging.getLogger(__name__)
    try:
        collection = mongo_manager.get_logs_collection()
        collection.insert_one(doc.model_dump())
        logger.info(
            "Logged AI request_id=%s provider=%s model=%s status=%s latency_ms=%.2f tokens=%d",
            doc.request_id,
            doc.provider,
            doc.model,
            doc.status,
            doc.latency_ms,
            doc.total_tokens,
        )
        return True, None
    except PyMongoError as exc:
        logger.error("Failed to insert call log into MongoDB: %s", exc)
        return False, str(exc)
