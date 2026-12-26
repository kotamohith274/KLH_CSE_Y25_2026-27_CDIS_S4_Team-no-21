"""Live end-to-end integration test with local Ollama (llama3.2) and MongoDB."""

from __future__ import annotations

from app.config import get_settings


def test_live_ollama_and_mongodb_end_to_end(api_client, isolated_test_db):
    providers_res = api_client.get("/api/playground/providers")
    assert providers_res.status_code == 200
    providers = providers_res.json()
    ollama = next(p for p in providers if p["provider"] == "ollama")
    assert ollama["reachable"] is True
    assert any("llama3.2" in m for m in ollama["models"])

    model_name = next(m for m in ollama["models"] if "llama3.2" in m)
    run_res = api_client.post(
        "/api/playground/run",
        json={
            "provider": "ollama",
            "model": model_name,
            "prompt": "Reply with exactly two words: Monitoring Ready.",
            "temperature": 0.1,
            "max_tokens": 32,
        },
    )
    assert run_res.status_code == 200
    body = run_res.json()
    assert body["status"] == "success"
    assert len(body["response_text"].strip()) > 0
    assert body["input_tokens"] > 0
    assert body["output_tokens"] > 0
    assert body["total_tokens"] == body["input_tokens"] + body["output_tokens"]
    assert body["tokens_estimated"] is False
    assert body["token_source"] == "provider"
    assert body["latency_ms"] > 0
    assert body["estimated_cost"] == 0.0

    # Verify stored document in MongoDB
    col = isolated_test_db[get_settings().MONGODB_COLLECTION]
    stored = col.find_one({"request_id": body["request_id"]})
    assert stored is not None
    assert stored["provider"] == "ollama"
    assert stored["model"] == model_name
    assert stored["status"] == "success"
