"""MongoDB-backed analytics aggregation endpoints."""

from __future__ import annotations

from datetime import datetime, time, timezone
from typing import Any, Literal, Optional

from fastapi import APIRouter, Query

from app.database import mongo_manager

router = APIRouter(prefix="/api/analytics", tags=["Analytics"])


def serialize_call_log(doc: dict[str, Any]) -> dict[str, Any]:
    """Normalize new and legacy MongoDB call_logs documents for safe JSON serialization."""
    raw_id = doc.pop("_id", None)
    ts = doc.get("timestamp")
    if isinstance(ts, datetime):
        doc["timestamp"] = ts.astimezone(timezone.utc).isoformat()
    if not doc.get("request_id"):
        doc["request_id"] = f"legacy-{raw_id}" if raw_id else "legacy-record"
    raw_provider = str(doc.get("provider") or "ollama")
    if raw_provider == "OllamaProvider":
        doc["provider"] = "ollama"
    if doc.get("status") == "failed":
        doc["status"] = "error"
    doc.setdefault("input_tokens", 0)
    doc.setdefault("output_tokens", 0)
    doc.setdefault("total_tokens", 0)
    doc.setdefault("tokens_estimated", False)
    doc.setdefault("token_source", "provider")
    doc["estimated_cost"] = float(doc.get("estimated_cost", doc.get("cost", 0.0)) or 0.0)
    doc.setdefault("currency", "USD")
    doc.setdefault("is_local_inference", doc.get("provider") == "ollama")
    if not doc.get("prompt_preview") and doc.get("prompt"):
        p = str(doc["prompt"])
        doc["prompt_preview"] = p[:240] + ("..." if len(p) > 240 else "")
    if not doc.get("error_message") and doc.get("error"):
        doc["error_message"] = str(doc["error"])
        doc.setdefault("error_type", "LegacyError")
    return doc


def _parse_date_range(
    provider: Optional[str],
    start_date: Optional[str],
    end_date: Optional[str],
) -> dict[str, Any]:
    """Build a MongoDB filter query from optional provider and date filters."""
    query: dict[str, Any] = {}
    if provider and provider != "all":
        if provider == "ollama":
            query["provider"] = {"$in": ["ollama", "OllamaProvider"]}
        else:
            query["provider"] = provider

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
    return query


@router.get("/summary")
def get_analytics_summary(
    provider: Optional[str] = Query(default=None),
    start_date: Optional[str] = Query(default=None),
    end_date: Optional[str] = Query(default=None),
    granularity: Literal["hour", "day"] = Query(default="hour"),
) -> dict[str, Any]:
    """Compute real-time dashboard KPIs, provider comparisons, and time-series charts from MongoDB."""
    collection = mongo_manager.get_logs_collection()
    match_query = _parse_date_range(provider, start_date, end_date)
    match_stage = {"$match": match_query} if match_query else {"$match": {}}

    overall_pipeline = [
        match_stage,
        {
            "$group": {
                "_id": None,
                "total_requests": {"$sum": 1},
                "successful_requests": {
                    "$sum": {"$cond": [{"$eq": ["$status", "success"]}, 1, 0]}
                },
                "failed_requests": {
                    "$sum": {"$cond": [{"$in": ["$status", ["error", "failed"]]}, 1, 0]}
                },
                "total_input_tokens": {"$sum": {"$ifNull": ["$input_tokens", 0]}},
                "total_output_tokens": {"$sum": {"$ifNull": ["$output_tokens", 0]}},
                "total_tokens": {"$sum": {"$ifNull": ["$total_tokens", 0]}},
                "estimated_total_cost": {
                    "$sum": {"$ifNull": ["$estimated_cost", {"$ifNull": ["$cost", 0.0]}]}
                },
                "avg_latency_ms": {"$avg": {"$ifNull": ["$latency_ms", 0.0]}},
                "min_latency_ms": {"$min": {"$ifNull": ["$latency_ms", 0.0]}},
                "max_latency_ms": {"$max": {"$ifNull": ["$latency_ms", 0.0]}},
            }
        },
    ]

    overall_rows = list(collection.aggregate(overall_pipeline))
    if overall_rows:
        row = overall_rows[0]
        total_req = int(row.get("total_requests", 0))
        succ_req = int(row.get("successful_requests", 0))
        fail_req = int(row.get("failed_requests", 0))
        kpis = {
            "total_requests": total_req,
            "successful_requests": succ_req,
            "failed_requests": fail_req,
            "success_rate": round((succ_req / total_req) * 100.0, 2) if total_req else 0.0,
            "total_input_tokens": int(row.get("total_input_tokens", 0)),
            "total_output_tokens": int(row.get("total_output_tokens", 0)),
            "total_tokens": int(row.get("total_tokens", 0)),
            "estimated_total_cost": round(float(row.get("estimated_total_cost", 0.0)), 6),
            "avg_latency_ms": round(float(row.get("avg_latency_ms") or 0.0), 2),
            "fastest_latency_ms": round(float(row.get("min_latency_ms") or 0.0), 2),
            "slowest_latency_ms": round(float(row.get("max_latency_ms") or 0.0), 2),
        }
    else:
        kpis = {
            "total_requests": 0,
            "successful_requests": 0,
            "failed_requests": 0,
            "success_rate": 0.0,
            "total_input_tokens": 0,
            "total_output_tokens": 0,
            "total_tokens": 0,
            "estimated_total_cost": 0.0,
            "avg_latency_ms": 0.0,
            "fastest_latency_ms": 0.0,
            "slowest_latency_ms": 0.0,
        }

    # Also find fastest and slowest successful requests (more meaningful than instant config failures)
    success_query = {**match_query, "status": "success"}
    fastest_doc = collection.find_one(
        success_query,
        {"_id": 0, "request_id": 1, "provider": 1, "model": 1, "latency_ms": 1, "timestamp": 1},
        sort=[("latency_ms", 1)],
    )
    slowest_doc = collection.find_one(
        success_query,
        {"_id": 0, "request_id": 1, "provider": 1, "model": 1, "latency_ms": 1, "timestamp": 1},
        sort=[("latency_ms", -1)],
    )
    if fastest_doc and isinstance(fastest_doc.get("timestamp"), datetime):
        fastest_doc["timestamp"] = fastest_doc["timestamp"].astimezone(timezone.utc).isoformat()
    if slowest_doc and isinstance(slowest_doc.get("timestamp"), datetime):
        slowest_doc["timestamp"] = slowest_doc["timestamp"].astimezone(timezone.utc).isoformat()

    if fastest_doc:
        kpis["fastest_latency_ms"] = round(float(fastest_doc["latency_ms"]), 2)
    if slowest_doc:
        kpis["slowest_latency_ms"] = round(float(slowest_doc["latency_ms"]), 2)

    # Provider breakdown
    provider_pipeline = [
        match_stage,
        {
            "$group": {
                "_id": {
                    "$cond": [
                        {"$eq": ["$provider", "OllamaProvider"]},
                        "ollama",
                        "$provider",
                    ]
                },
                "requests": {"$sum": 1},
                "successful_requests": {
                    "$sum": {"$cond": [{"$eq": ["$status", "success"]}, 1, 0]}
                },
                "failed_requests": {
                    "$sum": {"$cond": [{"$in": ["$status", ["error", "failed"]]}, 1, 0]}
                },
                "input_tokens": {"$sum": {"$ifNull": ["$input_tokens", 0]}},
                "output_tokens": {"$sum": {"$ifNull": ["$output_tokens", 0]}},
                "total_tokens": {"$sum": {"$ifNull": ["$total_tokens", 0]}},
                "estimated_cost": {
                    "$sum": {"$ifNull": ["$estimated_cost", {"$ifNull": ["$cost", 0.0]}]}
                },
                "avg_latency_ms": {"$avg": {"$ifNull": ["$latency_ms", 0.0]}},
                "fastest_latency_ms": {"$min": {"$ifNull": ["$latency_ms", 0.0]}},
                "slowest_latency_ms": {"$max": {"$ifNull": ["$latency_ms", 0.0]}},
            }
        },
        {"$sort": {"requests": -1}},
    ]

    provider_breakdown = []
    for p in collection.aggregate(provider_pipeline):
        reqs = int(p["requests"])
        succ = int(p["successful_requests"])
        provider_breakdown.append(
            {
                "provider": p["_id"],
                "requests": reqs,
                "successful_requests": succ,
                "failed_requests": int(p["failed_requests"]),
                "success_rate": round((succ / reqs) * 100.0, 2) if reqs else 0.0,
                "input_tokens": int(p["input_tokens"]),
                "output_tokens": int(p["output_tokens"]),
                "total_tokens": int(p["total_tokens"]),
                "estimated_cost": round(float(p["estimated_cost"]), 6),
                "avg_latency_ms": round(float(p.get("avg_latency_ms") or 0.0), 2),
                "fastest_latency_ms": round(float(p.get("fastest_latency_ms") or 0.0), 2),
                "slowest_latency_ms": round(float(p.get("slowest_latency_ms") or 0.0), 2),
            }
        )

    # Model breakdown
    model_pipeline = [
        match_stage,
        {
            "$group": {
                "_id": {
                    "provider": {
                        "$cond": [
                            {"$eq": ["$provider", "OllamaProvider"]},
                            "ollama",
                            "$provider",
                        ]
                    },
                    "model": "$model",
                },
                "requests": {"$sum": 1},
                "successful_requests": {
                    "$sum": {"$cond": [{"$eq": ["$status", "success"]}, 1, 0]}
                },
                "failed_requests": {
                    "$sum": {"$cond": [{"$in": ["$status", ["error", "failed"]]}, 1, 0]}
                },
                "input_tokens": {"$sum": {"$ifNull": ["$input_tokens", 0]}},
                "output_tokens": {"$sum": {"$ifNull": ["$output_tokens", 0]}},
                "total_tokens": {"$sum": {"$ifNull": ["$total_tokens", 0]}},
                "estimated_cost": {
                    "$sum": {"$ifNull": ["$estimated_cost", {"$ifNull": ["$cost", 0.0]}]}
                },
                "avg_latency_ms": {"$avg": {"$ifNull": ["$latency_ms", 0.0]}},
            }
        },
        {"$sort": {"requests": -1}},
    ]

    model_breakdown = []
    for m in collection.aggregate(model_pipeline):
        reqs = int(m["requests"])
        succ = int(m["successful_requests"])
        model_breakdown.append(
            {
                "provider": m["_id"]["provider"],
                "model": m["_id"]["model"],
                "requests": reqs,
                "successful_requests": succ,
                "failed_requests": int(m["failed_requests"]),
                "success_rate": round((succ / reqs) * 100.0, 2) if reqs else 0.0,
                "input_tokens": int(m["input_tokens"]),
                "output_tokens": int(m["output_tokens"]),
                "total_tokens": int(m["total_tokens"]),
                "estimated_cost": round(float(m["estimated_cost"]), 6),
                "avg_latency_ms": round(float(m.get("avg_latency_ms") or 0.0), 2),
            }
        )

    # Time-series aggregation
    date_format = "%Y-%m-%d %H:00" if granularity == "hour" else "%Y-%m-%d"
    ts_pipeline = [
        match_stage,
        {
            "$group": {
                "_id": {
                    "$dateToString": {
                        "format": date_format,
                        "date": "$timestamp",
                        "timezone": "UTC",
                    }
                },
                "requests": {"$sum": 1},
                "successful_requests": {
                    "$sum": {"$cond": [{"$eq": ["$status", "success"]}, 1, 0]}
                },
                "failed_requests": {
                    "$sum": {"$cond": [{"$in": ["$status", ["error", "failed"]]}, 1, 0]}
                },
                "input_tokens": {"$sum": {"$ifNull": ["$input_tokens", 0]}},
                "output_tokens": {"$sum": {"$ifNull": ["$output_tokens", 0]}},
                "total_tokens": {"$sum": {"$ifNull": ["$total_tokens", 0]}},
                "estimated_cost": {
                    "$sum": {"$ifNull": ["$estimated_cost", {"$ifNull": ["$cost", 0.0]}]}
                },
                "avg_latency_ms": {"$avg": {"$ifNull": ["$latency_ms", 0.0]}},
            }
        },
        {"$sort": {"_id": 1}},
    ]

    timeseries = [
        {
            "bucket": item["_id"],
            "requests": int(item["requests"]),
            "successful_requests": int(item["successful_requests"]),
            "failed_requests": int(item["failed_requests"]),
            "input_tokens": int(item["input_tokens"]),
            "output_tokens": int(item["output_tokens"]),
            "total_tokens": int(item["total_tokens"]),
            "estimated_cost": round(float(item["estimated_cost"]), 6),
            "avg_latency_ms": round(float(item.get("avg_latency_ms") or 0.0), 2),
        }
        for item in collection.aggregate(ts_pipeline)
    ]

    # Error breakdown
    error_pipeline = [
        {"$match": {**match_query, "status": {"$in": ["error", "failed"]}}},
        {"$sort": {"timestamp": -1}},
        {
            "$group": {
                "_id": {
                    "provider": {
                        "$cond": [
                            {"$eq": ["$provider", "OllamaProvider"]},
                            "ollama",
                            "$provider",
                        ]
                    },
                    "error_type": {"$ifNull": ["$error_type", "ProviderError"]},
                },
                "count": {"$sum": 1},
                "latest_message": {
                    "$first": {"$ifNull": ["$error_message", "$error"]}
                },
                "latest_timestamp": {"$first": "$timestamp"},
            }
        },
        {"$sort": {"count": -1}},
    ]
    error_breakdown = []
    for err in collection.aggregate(error_pipeline):
        ts_val = err.get("latest_timestamp")
        error_breakdown.append(
            {
                "provider": err["_id"]["provider"],
                "error_type": err["_id"]["error_type"],
                "count": int(err["count"]),
                "latest_message": err.get("latest_message"),
                "latest_timestamp": ts_val.astimezone(timezone.utc).isoformat()
                if isinstance(ts_val, datetime)
                else ts_val,
            }
        )

    # Recent requests (latest 10 for dashboard table)
    recent_cursor = collection.find(match_query).sort("timestamp", -1).limit(10)
    recent_requests = [serialize_call_log(doc) for doc in recent_cursor]

    return {
        "kpis": kpis,
        "fastest_request": fastest_doc,
        "slowest_request": slowest_doc,
        "provider_breakdown": provider_breakdown,
        "model_breakdown": model_breakdown,
        "timeseries": timeseries,
        "error_breakdown": error_breakdown,
        "recent_requests": recent_requests,
    }
