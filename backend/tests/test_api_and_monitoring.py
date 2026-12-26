"""API, MongoDB monitoring, failure tracking, privacy, and analytics tests."""

from __future__ import annotations

from app.config import get_settings
from app.services.providers.base import ProviderResult
from app.services.providers.ollama_provider import OllamaProvider


def test_health_endpoint(api_client):
    res = api_client.get("/api/health")
    assert res.status_code == 200
    body = res.json()
    assert body["services"]["mongodb"]["connected"] is True
    assert body["services"]["mongodb"]["database"] == "llm_monitoring_test"


def test_monitored_request_and_failure_logging_and_analytics(api_client, isolated_test_db, monkeypatch):
    async def fake_generate(self, model, prompt, system_prompt=None, temperature=0.7, max_tokens=1024):
        return ProviderResult(
            response_text="Mocked provider reply for unit verification.",
            input_tokens=20,
            output_tokens=30,
            total_tokens=50,
        )

    monkeypatch.setattr(OllamaProvider, "generate", fake_generate)

    # 1. Successful monitored request
    ok_res = api_client.post(
        "/api/playground/run",
        json={
            "provider": "ollama",
            "model": "llama3.2:latest",
            "prompt": "What is cloud observability?",
        },
    )
    assert ok_res.status_code == 200
    ok_data = ok_res.json()
    assert ok_data["status"] == "success"
    assert ok_data["input_tokens"] == 20
    assert ok_data["output_tokens"] == 30
    assert ok_data["total_tokens"] == 50
    assert ok_data["tokens_estimated"] is False
    assert ok_data["estimated_cost"] == 0.0

    # 2. Failed monitored request (unconfigured Gemini key)
    monkeypatch.setenv("GEMINI_API_KEY", "")
    get_settings.cache_clear()
    fail_res = api_client.post(
        "/api/playground/run",
        json={
            "provider": "gemini",
            "model": "gemini-2.5-flash",
            "prompt": "Trigger unconfigured key error",
        },
    )
    assert fail_res.status_code == 200
    fail_data = fail_res.json()
    assert fail_data["status"] == "error"
    assert fail_data["error_type"] == "ConfigurationError"
    assert "GEMINI_API_KEY" in fail_data["error_message"]

    # 3. Verify both documents exist in MongoDB call_logs
    col = isolated_test_db[get_settings().MONGODB_COLLECTION]
    assert col.count_documents({}) == 2
    assert col.count_documents({"status": "success"}) == 1
    assert col.count_documents({"status": "error"}) == 1

    # 4. Verify analytics summary aggregates MongoDB accurately
    summary = api_client.get("/api/analytics/summary").json()
    assert summary["kpis"]["total_requests"] == 2
    assert summary["kpis"]["successful_requests"] == 1
    assert summary["kpis"]["failed_requests"] == 1
    assert summary["kpis"]["success_rate"] == 50.0
    assert summary["kpis"]["total_tokens"] == 50
    assert len(summary["error_breakdown"]) == 1

    # 5. Verify logs pagination & CSV export
    logs_res = api_client.get("/api/logs?status=error").json()
    assert logs_res["total"] == 1
    assert logs_res["items"][0]["request_id"] == fail_data["request_id"]

    csv_res = api_client.get("/api/logs/export?format=csv")
    assert csv_res.status_code == 200
    assert "request_id,timestamp,provider" in csv_res.text


def test_privacy_metadata_only_and_pricing_override(api_client, isolated_test_db, monkeypatch):
    # Switch prompt logging to metadata_only
    upd = api_client.put(
        "/api/settings/monitoring",
        json={"prompt_logging_mode": "metadata_only", "prompt_preview_length": 100},
    )
    assert upd.status_code == 200

    async def fake_generate(self, model, prompt, system_prompt=None, temperature=0.7, max_tokens=1024):
        return ProviderResult(response_text="ok", input_tokens=10, output_tokens=5, total_tokens=15)

    monkeypatch.setattr(OllamaProvider, "generate", fake_generate)

    res = api_client.post(
        "/api/playground/run",
        json={"provider": "ollama", "model": "llama3.2:latest", "prompt": "Secret internal prompt"},
    ).json()

    col = isolated_test_db[get_settings().MONGODB_COLLECTION]
    stored = col.find_one({"request_id": res["request_id"]})
    assert stored["prompt_logging_mode"] == "metadata_only"
    assert stored["prompt_text"] is None
    assert stored["prompt_preview"] is None
    assert len(stored["prompt_sha256"]) == 64

    # Pricing override update & reset
    price_upd = api_client.put(
        "/api/settings/pricing",
        json={
            "provider": "openai",
            "model": "gpt-4o-mini",
            "input_price_per_1m": 1.0,
            "output_price_per_1m": 2.0,
        },
    )
    assert price_upd.status_code == 200
    assert price_upd.json()["pricing"]["providers"]["openai"]["models"]["gpt-4o-mini"]["input_price_per_1m"] == 1.0

    reset_res = api_client.post("/api/settings/pricing/reset")
    assert reset_res.status_code == 200
    assert reset_res.json()["pricing"]["providers"]["openai"]["models"]["gpt-4o-mini"]["input_price_per_1m"] == 0.15
