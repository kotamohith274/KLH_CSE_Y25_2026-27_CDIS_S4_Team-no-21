# Project Description — CloudLLM Monitor

**Full Title:** Cloud-Based Generative AI Monitoring, Observability and Cost Optimization Platform  
**Course:** Cloud Infrastructure and Services (`25CS2206E`)  
**Academic Year:** 2026–2027  
**University:** KLH University  
**Team Members:**
- **A-DEERAJ** (`2520030113`)
- **K-MOHITH** (`2520030520`)

**Project Guide:** Dr. V. Sireesha, Professor, Department of CSE  
**Evaluation Milestone:** Review-2 — 9 December 2026  

---

## 1. Abstract

As Generative AI applications rapidly integrate Large Language Models (LLMs) across local and cloud environments, developers and cloud architects face critical blind spots in usage observability, response latency, reliability tracking, and cost governance. **CloudLLM Monitor** is an end-to-end monitoring, observability, and cost optimization platform built using **React, Vite, Tailwind CSS, Recharts, Python FastAPI, MongoDB, and Docker**. Acting as a unified AI Gateway rather than an LLM replacement, the platform connects to local inference (**Ollama / `llama3.2:latest`**) and cloud APIs (**Google Gemini** and **OpenAI** when configured), records real token counts, wall-clock latency, errors, and estimated API costs in **MongoDB (`llm_monitoring.call_logs`)**, and presents actionable real-time analytics through a modern dark-navy dashboard. The platform is also containerized and architected for **Amazon Web Services (EC2, VPC, IAM, CloudWatch, and S3)**.

---

## 2. Problem Statement

Teams adopting Generative AI routinely interact with multiple providers—running local models like Llama 3.2 for zero-fee experimentation while evaluating cloud APIs such as Gemini and OpenAI for production workloads. Without centralized telemetry:
1. **No Unified Metrics:** Token usage (`input_tokens`, `output_tokens`), latency spikes, and model behavior remain siloed.
2. **Untracked Failures:** Provider timeouts, invalid model requests, and missing API credentials fail silently without persistent audit trails.
3. **Opaque Cost Estimation:** Comparing local compute trade-offs against pay-per-token cloud pricing is manual and error-prone.
4. **Security & Privacy Risks:** Hardcoding API keys in frontend clients or logging raw user prompts creates compliance vulnerabilities.

---

## 3. Objectives

- Build an interactive **AI Playground** supporting **Ollama (`llama3.2:latest`)** alongside extensible **Google Gemini** and **OpenAI** adapters.
- Capture real provider metadata (`prompt_eval_count` and `eval_count` from Ollama; `usageMetadata` from Gemini; `usage` from OpenAI) and apply a documented fallback estimator (`chars_div_4_ceil`) when unavailable.
- Implement configurable per-model cost estimation using:
  `Estimated Cost = (Input Tokens × Input Price + Output Tokens × Output Price) / 1,000,000`
  clearly distinguishing estimates from official billing and treating local Ollama inference as `$0.00` API fee (while noting local hardware/electricity costs).
- Persist all successful and failed executions in **MongoDB (`llm_monitoring.call_logs`)** with indexing and aggregation pipelines powering live React + Recharts dashboards.
- Package the platform with **Docker**, **Docker Compose**, and **AWS architecture blueprints** (EC2, CloudWatch, S3, IAM, VPC).

---

## 4. System Architecture & Technology Stack

- **Frontend:** React 18, Vite, Tailwind CSS, Recharts, Lucide Icons — providing five working views: **Dashboard**, **AI Playground**, **Request History**, **Provider Comparison**, and **Settings**.
- **Backend & AI Gateway:** FastAPI, Pydantic / Pydantic Settings, HTTPX, Uvicorn — mediating requests, timing latency with `time.perf_counter()`, applying prompt privacy policies (`preview`, `metadata_only`, `full`), and storing telemetry.
- **Database:** MongoDB Community Server (`llm_monitoring` database, `call_logs` and `app_settings` collections) accessed via PyMongo with 6 query-optimized indexes.
- **Cloud Readiness:** Multi-stage `Dockerfile`, `docker-compose.yml`, CloudWatch-compatible structured JSON logging (`CLOUDWATCH_ENABLED`), and Amazon S3 report snapshot export (`POST /api/logs/export-s3`) via `boto3`.

---

## 5. Implementation Highlights & Verification Results

1. **Automated Testing (`pytest`):** Unit, API, privacy, MongoDB aggregation, and live Ollama end-to-end integration tests verified all core requirements cleanly.
2. **Live Application Verification:** Executed real `llama3.2:latest` prompts via the React AI Playground (`44,350 ms` / `287` tokens and `67,619 ms` / `442` tokens) plus monitored `ConfigurationError` failure tracking for unconfigured cloud keys, observing live KPI, chart, and Request History updates backed directly by `llm_monitoring.call_logs`.
3. **Privacy & Security:** API keys remain strictly server-side in `backend/.env` and are never exposed to the browser, while prompts are hashed (`SHA-256`) and truncated/redacted according to configurable privacy rules.

---

## 6. Conclusion

CloudLLM Monitor delivers a clean, modular, and academically verifiable Generative AI observability control plane suitable for both local developer workstations and production AWS EC2/VPC cloud deployments.
