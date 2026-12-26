"""Request history, single-log inspection, and export endpoints."""

from __future__ import annotations

import json
import re
from datetime import datetime, time, timezone
from typing import Any, Literal, Optional

from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import Response

from app.database import mongo_manager
from app.models.schemas import LogsListResponse
from app.routes.analytics import serialize_call_log
from app.services.monitoring.s3_exporter import (
    export_logs_to_s3,
    fetch_logs_for_export,
    logs_to_csv_string,
)

router = APIRouter(prefix="/api/logs", tags=["Request Logs"])


@router.get("", response_model=LogsListResponse)
def list_call_logs(
    provider: Optional[str] = Query(default=None),
    status: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None),
    start_date: Optional[str] = Query(default=None),
    end_date: Optional[str] = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
) -> LogsListResponse:
    """List paginated call_logs from MongoDB with filtering and search."""
    query: dict[str, Any] = {}
    if provider and provider != "all":
        query["provider"] = {"$in": ["ollama", "OllamaProvider"]} if provider == "ollama" else provider
    if status and status != "all":
        query["status"] = {"$in": ["error", "failed"]} if status == "error" else status

    ts_filter: dict[str, datetime] = {}
    if start_date:
        parsed_start = datetime.fromisoformat(start_date.replace("Z", "+00:00"))
        if parsed_start.tzinfo is None:
            parsed_start = datetime.combine(parsed_start.date(), time.min, tzinfo=timezone.utc)
        ts_filter["$gte"] = parsed_start
    if end_date:
        parsed_end = datetime.fromisoformat(end_date.replace("Z", "+00:00"))
        if parsed_end.tzinfo is None:
            parsed_end = datetime.combine(parsed_end.date(), time.max, tzinfo=timezone.utc)
        ts_filter["$lte"] = parsed_end
    if ts_filter:
        query["timestamp"] = ts_filter

    if search and search.strip():
        escaped = re.escape(search.strip())
        regex = {"$regex": escaped, "$options": "i"}
        query["$or"] = [
            {"request_id": regex},
            {"model": regex},
            {"prompt_preview": regex},
            {"prompt": regex},
            {"error_message": regex},
            {"error": regex},
        ]

    collection = mongo_manager.get_logs_collection()
    total = collection.count_documents(query)
    skip = (page - 1) * page_size
    cursor = collection.find(query).sort("timestamp", -1).skip(skip).limit(page_size)
    items = [serialize_call_log(doc) for doc in cursor]

    return LogsListResponse(total=total, page=page, page_size=page_size, items=items)


@router.get("/export")
def export_logs(
    format: Literal["json", "csv"] = Query(default="json"),
    provider: Optional[str] = Query(default=None),
    status: Optional[str] = Query(default=None),
) -> Response:
    """Download filtered request logs in JSON or CSV format."""
    rows = fetch_logs_for_export(provider=provider, status=status)
    if format == "csv":
        csv_body = logs_to_csv_string(rows)
        return Response(
            content=csv_body,
            media_type="text/csv",
            headers={"Content-Disposition": 'attachment; filename="cloudllm_call_logs.csv"'},
        )
    json_body = json.dumps(
        {
            "exported_at": datetime.now(timezone.utc).isoformat(),
            "record_count": len(rows),
            "records": rows,
        },
        indent=2,
    )
    return Response(
        content=json_body,
        media_type="application/json",
        headers={"Content-Disposition": 'attachment; filename="cloudllm_call_logs.json"'},
    )


@router.post("/export-s3")
def export_logs_s3(
    provider: Optional[str] = Query(default=None),
    status: Optional[str] = Query(default=None),
) -> dict[str, Any]:
    """Export call logs snapshot to Amazon S3 when configured."""
    return export_logs_to_s3(provider=provider, status=status)


@router.get("/{request_id}")
def get_call_log_detail(request_id: str) -> dict[str, Any]:
    """Fetch a single call log document by unique request_id."""
    collection = mongo_manager.get_logs_collection()
    doc = collection.find_one({"request_id": request_id})
    if not doc:
        raise HTTPException(status_code=404, detail=f"Request log '{request_id}' not found.")
    return serialize_call_log(doc)
