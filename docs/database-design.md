# Database Design Document — CloudLLM Monitor

**Project:** CloudLLM Monitor (Cloud-Based Generative AI Monitoring, Observability and Cost Optimization Platform)  
**Course:** Cloud Infrastructure and Services (`25CS2206E`) — KLH University  
**Team:** A-DEERAJ (`2520030113`), K-MOHITH (`2520030520`)  
**Project Guide:** Dr. V. Sireesha, Professor, Department of CSE  

---

## 1. Database Name

`llm_monitoring`

Hosted on **MongoDB Community Server** (configured via `MONGODB_URI` in `backend/.env`, defaulting to `mongodb://localhost:27017` for local development or `mongodb://mongodb:27017` in Docker Compose).

---

## 2. Collection Names

1. **`call_logs`** (Primary Telemetry Collection) — Stores one document per AI request executed through the AI Gateway, covering both successful invocations and failed requests.
2. **`app_settings`** (Runtime Configuration Collection) — Stores optional user-updated overrides from the Settings UI (`monitoring_settings` for prompt privacy rules and `pricing_overrides` for per-model USD pricing rates).

---

## 3. Document Structure (`call_logs`)

Every document inserted into `llm_monitoring.call_logs` adheres to the `CallLogDocument` Pydantic schema defined in `backend/app/models/schemas.py`:

```json
{
  "request_id": "string (UUID v4, unique)",
  "provider": "string ('ollama' | 'gemini' | 'openai')",
  "model": "string",
  "prompt_logging_mode": "string ('full' | 'preview' | 'metadata_only')",
  "prompt_text": "string | null",
  "prompt_preview": "string | null",
  "prompt_sha256": "string (64-char hex digest)",
  "prompt_chars": "int32 / int64",
  "response_preview": "string | null",
  "input_tokens": "int32 / int64",
  "output_tokens": "int32 / int64",
  "total_tokens": "int32 / int64",
  "tokens_estimated": "boolean",
  "token_source": "string ('provider' | 'estimated')",
  "token_estimation_method": "string | null",
  "latency_ms": "double",
  "estimated_cost": "double",
  "currency": "string ('USD')",
  "cost_is_estimated": "boolean",
  "is_local_inference": "boolean",
  "billing_note": "string",
  "status": "string ('success' | 'error')",
  "error_message": "string | null",
  "error_type": "string | null",
  "timestamp": "BSON Date (UTC)"
}
```

---

## 4. Field Descriptions & Data Types

| Field | BSON / Python Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `_id` | `ObjectId` | Auto | MongoDB internal primary key generated on insert (stripped from API responses). |
| `request_id` | `String` (`str`) | Yes | Globally unique UUID v4 assigned by the AI Gateway for end-to-end request tracing. |
| `provider` | `String` (`Literal`) | Yes | Generative AI provider name: `"ollama"`, `"gemini"`, or `"openai"`. |
| `model` | `String` (`str`) | Yes | Target model identifier (e.g., `"llama3.2:latest"`, `"gemini-2.5-flash"`, `"gpt-4o-mini"`). |
| `prompt_logging_mode` | `String` (`Literal`) | Yes | Privacy policy active at logging time: `"full"`, `"preview"`, or `"metadata_only"`. |
| `prompt_text` | `String \| Null` | No | Full prompt text; populated **only** when `prompt_logging_mode == "full"`. |
| `prompt_preview` | `String \| Null` | No | Truncated prompt preview (default 240 chars); `null` in `"metadata_only"` mode. |
| `prompt_sha256` | `String` (`str`) | Yes | SHA-256 hash of the prompt so deduplication/audit works without storing sensitive text. |
| `prompt_chars` | `Int` (`int`) | Yes | Character length of the input prompt. |
| `response_preview` | `String \| Null` | No | Truncated snippet (up to 300 chars) of the AI output on success; `null` on failure. |
| `input_tokens` | `Int` (`int`) | Yes | Input/prompt tokens consumed (`prompt_eval_count` for Ollama). `0` if request failed prior to completion. |
| `output_tokens` | `Int` (`int`) | Yes | Output/completion tokens generated (`eval_count` for Ollama). `0` on failure. |
| `total_tokens` | `Int` (`int`) | Yes | Sum of `input_tokens + output_tokens` (or provider-supplied total). |
| `tokens_estimated` | `Boolean` (`bool`) | Yes | `false` when real provider token metadata was returned; `true` when estimated. |
| `token_source` | `String` (`Literal`) | Yes | `"provider"` when reported by the AI API/Ollama, `"estimated"` when computed via fallback. |
| `token_estimation_method` | `String \| Null` | No | `"chars_div_4_ceil"` when fallback estimation is used; `null` when provider counts exist. |
| `latency_ms` | `Double` (`float`) | Yes | Wall-clock round-trip request duration measured in milliseconds (`time.perf_counter()`). |
| `estimated_cost` | `Double` (`float`) | Yes | Estimated USD cost calculated via `(input_tokens * input_rate + output_tokens * output_rate) / 1,000,000`. |
| `currency` | `String` (`str`) | Yes | Cost currency code (`"USD"`). |
| `cost_is_estimated` | `Boolean` (`bool`) | Yes | Always `true` to clearly distinguish configurable estimates from official provider invoices. |
| `is_local_inference` | `Boolean` (`bool`) | Yes | `true` for local Ollama execution (`$0.00` API cost); `false` for cloud APIs. |
| `billing_note` | `String` (`str`) | Yes | Transparent billing note (e.g., noting local compute costs for Ollama vs estimated API charges). |
| `status` | `String` (`Literal`) | Yes | Execution outcome: `"success"` or `"error"`. |
| `error_message` | `String \| Null` | No | Sanitized error details captured when `status == "error"`; `null` on success. |
| `error_type` | `String \| Null` | No | Categorized exception type (e.g., `ConfigurationError`, `ConnectionError`, `ModelNotFoundError`). |
| `timestamp` | `Date` (`datetime`) | Yes | UTC timestamp when the gateway received the request. |

---

## 5. Indexes (`call_logs`)

Created automatically at startup by `MongoManager.ensure_indexes()` in `backend/app/database.py`:

| Index Name | Keys & Order | Properties | Query Optimization Purpose |
| :--- | :--- | :--- | :--- |
| `idx_request_id_unique` | `{ "request_id": 1 }` | `unique: true`, `partialFilterExpression: { "request_id": { "$type": "string" } }` | Enforces unique tracing IDs for string `request_id` records and gives O(log N) lookup on `/api/logs/{request_id}`. |
| `idx_timestamp_desc` | `{ "timestamp": -1 }` | — | Accelerates newest-first pagination on Request History and date-range filters. |
| `idx_provider` | `{ "provider": 1 }` | — | Speeds up provider dropdown filters and provider-wise `$group` aggregations. |
| `idx_status` | `{ "status": 1 }` | — | Optimizes failure tracking queries (`status: "error"`). |
| `idx_provider_timestamp` | `{ "provider": 1, "timestamp": -1 }` | Compound | Covers combined provider + date-range dashboard filters and sorted history views. |
| `idx_status_timestamp` | `{ "status": 1, "timestamp": -1 }` | Compound | Covers failure history filtering sorted by newest errors first. |

---

## 6. Example MongoDB Documents

### A. Successful Ollama Inference Document

```json
{
  "_id": "69378a124f2c901a88e01234",
  "request_id": "d8f29e12-71c4-4f21-a3b5-91f2a4c78810",
  "provider": "ollama",
  "model": "llama3.2:latest",
  "prompt_logging_mode": "preview",
  "prompt_text": null,
  "prompt_preview": "Explain why centralized AI request monitoring is essential for cloud-native LLM applications.",
  "prompt_sha256": "8e1f03b9c1a7b5d40292b28549f1135e63a8d08e51fd29c77f6202a1d95a4c11",
  "prompt_chars": 95,
  "response_preview": "Centralized AI request monitoring provides visibility into token consumption, latency anomalies, failure rates...",
  "input_tokens": 42,
  "output_tokens": 118,
  "total_tokens": 160,
  "tokens_estimated": false,
  "token_source": "provider",
  "token_estimation_method": null,
  "latency_ms": 1842.65,
  "estimated_cost": 0.0,
  "currency": "USD",
  "cost_is_estimated": true,
  "is_local_inference": true,
  "billing_note": "Local inference incurs $0.00 API fees; local compute, RAM/GPU, and electricity costs still apply.",
  "status": "success",
  "error_message": null,
  "error_type": null,
  "timestamp": "2026-12-09T03:30:10.124Z"
}
```

### B. Failed Request Document (Unconfigured Provider Key)

```json
{
  "_id": "69378a454f2c901a88e01235",
  "request_id": "4b9c1130-18f2-4d91-9e12-304fa187c921",
  "provider": "gemini",
  "model": "gemini-2.5-flash",
  "prompt_logging_mode": "preview",
  "prompt_text": null,
  "prompt_preview": "Compare serverless and EC2 deployments.",
  "prompt_sha256": "3b7190e0a2f43187d1a4c9f8b3c217d6e7f42a91a204207c152e0185aa4090e7",
  "prompt_chars": 39,
  "response_preview": null,
  "input_tokens": 0,
  "output_tokens": 0,
  "total_tokens": 0,
  "tokens_estimated": false,
  "token_source": "provider",
  "token_estimation_method": null,
  "latency_ms": 1.42,
  "estimated_cost": 0.0,
  "currency": "USD",
  "cost_is_estimated": true,
  "is_local_inference": false,
  "billing_note": "Estimated from configurable USD per 1M token rates; compare against Google Cloud Billing for actual charges.",
  "status": "error",
  "error_message": "GEMINI_API_KEY is not configured in backend/.env. Set credentials to invoke Gemini.",
  "error_type": "ConfigurationError",
  "timestamp": "2026-12-09T03:31:02.881Z"
}
```

---

## 7. How the Backend Inserts and Retrieves Records

### Insertion Flow (`backend/app/services/providers/gateway.py` + `logger.py`)
1. When `POST /api/playground/run` arrives, `execute_monitored_request()` creates a UUID `request_id` and records `start_time = time.perf_counter()`.
2. `sanitize_prompt_for_storage()` computes `prompt_sha256` and applies the configured `prompt_logging_mode` (`preview`, `metadata_only`, or `full`).
3. The selected provider adapter (`OllamaProvider`, `GeminiProvider`, or `OpenAIProvider`) executes the request.
4. On success, `resolve_token_counts()` extracts real usage metadata (`prompt_eval_count` & `eval_count` for Ollama) or applies `chars_div_4_ceil` estimation if unavailable; `calculate_estimated_cost()` computes USD cost using configured rates.
5. On failure (`ProviderError` or exception), `latency_ms`, `error_type`, and `error_message` are captured with `status="error"`.
6. In **both** paths, `persist_call_log(doc)` calls `collection.insert_one(doc.model_dump())` on `llm_monitoring.call_logs`.

### Retrieval & Aggregation Flow (`backend/app/routes/analytics.py` & `logs.py`)
1. **Dashboard KPIs & Charts (`GET /api/analytics/summary`):** Executes four MongoDB Aggregation Pipelines (`$match` -> `$group` -> `$sort`) directly in MongoDB to compute:
   - Overall request totals, success/error counts, success rate, token sums, estimated total cost, and average/fastest/slowest latency.
   - Provider-wise breakdown and model-wise breakdown.
   - Hourly/daily time-series buckets via `$dateToString`.
   - Error breakdown grouped by `(provider, error_type)`.
2. **Paginated Search & Export (`GET /api/logs`, `GET /api/logs/export`):** Uses `collection.count_documents(query)` and `collection.find(query, {"_id": 0}).sort("timestamp", -1).skip(...).limit(...)` with regex search and provider/status/date filters, plus JSON/CSV serialization and optional Amazon S3 upload.

---

## 8. Privacy & Security Safeguards

- **No API Keys in Database:** Provider credentials (`GEMINI_API_KEY`, `OPENAI_API_KEY`) are read only from server environment variables (`backend/.env`) and are never persisted in `call_logs` or returned to the frontend.
- **Configurable Prompt Logging:** Organizations can switch to `metadata_only` in Settings (or `PROMPT_LOGGING_MODE=metadata_only`) so sensitive user prompts are hashed (`prompt_sha256`) without storing plaintext prompt content.
