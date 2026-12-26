"""Report export utilities for local download and optional Amazon S3 upload."""

from __future__ import annotations

import csv
import io
import json
from datetime import datetime, timezone
from typing import Any

from app.config import get_settings
from app.database import mongo_manager


def fetch_logs_for_export(provider: str | None = None, status: str | None = None, limit: int = 1000) -> list[dict[str, Any]]:
    """Retrieve logs formatted for JSON/CSV export without MongoDB _id objects."""
    query: dict[str, Any] = {}
    if provider and provider != "all":
        query["provider"] = {"$in": ["ollama", "OllamaProvider"]} if provider == "ollama" else provider
    if status and status != "all":
        query["status"] = {"$in": ["error", "failed"]} if status == "error" else status

    collection = mongo_manager.get_logs_collection()
    cursor = collection.find(query).sort("timestamp", -1).limit(limit)
    rows: list[dict[str, Any]] = []
    for doc in cursor:
        raw_id = doc.pop("_id", None)
        if isinstance(doc.get("timestamp"), datetime):
            doc["timestamp"] = doc["timestamp"].astimezone(timezone.utc).isoformat()
        if not doc.get("request_id"):
            doc["request_id"] = f"legacy-{raw_id}" if raw_id else "legacy-record"
        if doc.get("provider") == "OllamaProvider":
            doc["provider"] = "ollama"
        if doc.get("status") == "failed":
            doc["status"] = "error"
        doc.setdefault("input_tokens", 0)
        doc.setdefault("output_tokens", 0)
        doc.setdefault("total_tokens", 0)
        doc.setdefault("token_source", "provider")
        doc["estimated_cost"] = float(doc.get("estimated_cost", doc.get("cost", 0.0)) or 0.0)
        doc.setdefault("currency", "USD")
        doc.setdefault("is_local_inference", doc.get("provider") == "ollama")
        if not doc.get("error_message") and doc.get("error"):
            doc["error_message"] = str(doc["error"])
        rows.append(doc)
    return rows


def logs_to_csv_string(rows: list[dict[str, Any]]) -> str:
    """Serialize call logs to CSV format."""
    fieldnames = [
        "request_id",
        "timestamp",
        "provider",
        "model",
        "status",
        "input_tokens",
        "output_tokens",
        "total_tokens",
        "token_source",
        "latency_ms",
        "estimated_cost",
        "currency",
        "is_local_inference",
        "error_message",
    ]
    buf = io.StringIO()
    writer = csv.DictWriter(buf, fieldnames=fieldnames, extrasaction="ignore")
    writer.writeheader()
    for row in rows:
        writer.writerow(row)
    return buf.getvalue()


def export_logs_to_s3(provider: str | None = None, status: str | None = None) -> dict[str, Any]:
    """Upload a JSON snapshot of call logs to S3 if bucket and credentials are configured."""
    settings = get_settings()
    if not settings.AWS_S3_BUCKET.strip():
        return {
            "uploaded": False,
            "reason": "AWS_S3_BUCKET is not configured in backend/.env. Local export remains available.",
            "s3_uri": None,
            "record_count": 0,
        }

    rows = fetch_logs_for_export(provider=provider, status=status)
    timestamp_slug = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    prefix = settings.AWS_S3_PREFIX.rstrip("/")
    key = f"{prefix}/call_logs_{timestamp_slug}.json" if prefix else f"call_logs_{timestamp_slug}.json"
    body = json.dumps(
        {
            "exported_at": datetime.now(timezone.utc).isoformat(),
            "record_count": len(rows),
            "records": rows,
        },
        indent=2,
    ).encode("utf-8")

    try:
        import boto3
        from botocore.exceptions import BotoCoreError, NoCredentialsError

        client = boto3.client("s3", region_name=settings.AWS_REGION)
        client.put_object(
            Bucket=settings.AWS_S3_BUCKET.strip(),
            Key=key,
            Body=body,
            ContentType="application/json",
        )
        return {
            "uploaded": True,
            "reason": "Report uploaded to Amazon S3.",
            "s3_uri": f"s3://{settings.AWS_S3_BUCKET.strip()}/{key}",
            "record_count": len(rows),
        }
    except (NoCredentialsError, BotoCoreError, Exception) as exc:
        return {
            "uploaded": False,
            "reason": f"S3 upload unavailable ({type(exc).__name__}): {exc}",
            "s3_uri": None,
            "record_count": len(rows),
        }
