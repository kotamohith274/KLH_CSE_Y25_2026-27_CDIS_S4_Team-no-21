# System Architecture — CloudLLM Monitor

**Project:** CloudLLM Monitor (Cloud-Based Generative AI Monitoring, Observability and Cost Optimization Platform)  
**Course:** Cloud Infrastructure and Services (`25CS2206E`) — KLH University  
**Team:** A-DEERAJ (`2520030113`), K-MOHITH (`2520030520`)  
**Project Guide:** Dr. V. Sireesha, Professor, Department of CSE  

---

## 1. End-to-End Application Architecture

```mermaid
flowchart TD
    User["User / Developer Browser"] --> ReactUI["React + Vite + Tailwind + Recharts Frontend"]
    ReactUI -->|HTTP /api/playground, /api/analytics, /api/logs, /api/settings| FastAPI["FastAPI Backend Server (Port 8000)"]

    subgraph Backend["FastAPI Monitoring Core"]
        FastAPI --> Gateway["AI Gateway (gateway.py)"]
        Gateway --> Providers["Provider Adapters"]
        Providers --> Ollama["Ollama Local API (localhost:11434)"]
        Providers --> Gemini["Google Gemini REST API (Optional Key)"]
        Providers --> OpenAI["OpenAI Chat API (Optional Key)"]

        Gateway --> Monitor["Telemetry Capture"]
        Monitor --> TokenEst["Token Resolver (Provider Metadata / chars_div_4_ceil)"]
        Monitor --> CostCalc["Cost Calculator (pricing_config.json + Overrides)"]
        Monitor --> Privacy["Prompt Sanitizer (full / preview / metadata_only)"]
    end

    Monitor -->|insert_one| MongoDB[("MongoDB Community Server\nllm_monitoring.call_logs")]
    MongoDB -->|Aggregation Pipelines & Queries| AnalyticsAPI["Analytics & Logs APIs"]
    AnalyticsAPI --> ReactUI
    AnalyticsAPI -->|Optional Snapshot| S3Export["Report Export (JSON / CSV / Amazon S3)"]
```

---

## 2. AWS Cloud Deployment Architecture

```mermaid
flowchart LR
    Internet["HTTPS / HTTP Clients"] --> VPC

    subgraph VPC["Amazon VPC (Network Isolation)"]
        SG["Security Group (Ports 80/443 Inbound, 27017 Private)"]
        subgraph PublicSubnet["Public Subnet"]
            ALB["Application Load Balancer (Optional)"]
            EC2["Amazon EC2 Instance\n(Docker Compose: Nginx Frontend + FastAPI Backend + MongoDB)"]
        end
        EC2 -.->|Local or Private Inference| OllamaNode["Ollama Model Runtime (llama3.2)"]
    end

    EC2 -->|IAM Instance Role| IAM["AWS IAM Role\n(Least-Privilege Policy)"]
    IAM -->|PutLogEvents| CloudWatch["Amazon CloudWatch Logs & Metrics"]
    IAM -->|PutObject| S3["Amazon S3 Bucket\n(Exported JSON/CSV Reports & Backups)"]
    EC2 -->|Outbound HTTPS via NAT/IGW| CloudAPIs["External AI APIs\n(Google Gemini / OpenAI)"]
```

---

## 3. Component Breakdown

### A. Frontend Layer (`frontend/`)
- **React 18 + Vite + Tailwind CSS + Recharts:** Provides a responsive, dark-navy observability console with five functional views:
  1. **Dashboard:** Displays real-time KPIs, token consumption area charts, provider cost/usage bar charts, success/failure pie chart, error breakdown, and recent requests from MongoDB.
  2. **AI Playground:** Allows model selection, temperature/max-token tuning, prompt submission, real-time loading/error feedback, and immediate inspection of captured request telemetry.
  3. **Request History:** Provides searchable, paginated MongoDB log inspection, JSON/CSV downloads, and optional S3 export snapshots.
  4. **Provider Comparison:** Compares provider latency profiles (`min`/`avg`/`max`), reliability, token throughput, and configured pricing tables.
  5. **Settings:** Exposes read-only provider credential readiness, editable prompt privacy mode (`preview` / `metadata_only` / `full`), and live per-model cost configuration.

### B. Backend & AI Gateway (`backend/app/`)
- **FastAPI + Pydantic:** Validates inputs (`PlaygroundRequest`, `PricingUpdatePayload`, `MonitoringSettingsUpdate`) and exposes REST endpoints under `/api/*`.
- **AI Gateway (`services/providers/gateway.py`):** Central interceptor that assigns a `request_id`, measures wall-clock latency (`time.perf_counter()`), dispatches to the target adapter (`OllamaProvider`, `GeminiProvider`, `OpenAIProvider`), captures both outputs and exceptions, and persists telemetry synchronously before returning to the user.
- **Monitoring Services (`services/monitoring/`):**
  - `token_estimator.py`: Uses provider-returned counts (`prompt_eval_count` and `eval_count` for Ollama) and falls back to `ceil(len(text) / 4)` when missing, explicitly marking `tokens_estimated=True`.
  - `cost_calculator.py`: Computes `(Input Tokens * Input Price + Output Tokens * Output Price) / 1,000,000` from `pricing_config.json` and MongoDB overrides, treating local Ollama inference as `$0.00` API cost while highlighting local compute costs.
  - `logger.py`: Sanitizes prompts per privacy settings and emits structured logs (CloudWatch-compatible JSON when `CLOUDWATCH_ENABLED=true`).
  - `s3_exporter.py`: Exports JSON/CSV files locally and uploads snapshots to Amazon S3 when `AWS_S3_BUCKET` and IAM credentials exist.

### C. Database Layer (`MongoDB`)
- Stores request telemetry in `llm_monitoring.call_logs` with six indexes (`request_id`, `timestamp`, `provider`, `status`, compound provider+timestamp, and compound status+timestamp) and runtime overrides in `llm_monitoring.app_settings`.

---

## 4. Monitored Request Lifecycle

1. User selects a provider (`ollama`), model (`llama3.2:latest`), and submits a prompt in **AI Playground**.
2. React sends `POST /api/playground/run` to FastAPI.
3. AI Gateway generates `request_id`, hashes the prompt (`SHA-256`), and records `start_time`.
4. `OllamaProvider` calls `POST http://localhost:11434/api/chat` with `stream: false`.
5. Ollama returns the generated text alongside `prompt_eval_count` and `eval_count`.
6. Gateway calculates `latency_ms`, resolves token metrics (`token_source="provider"`), and computes `estimated_cost = 0.0`.
7. `persist_call_log()` inserts the `CallLogDocument` into MongoDB `llm_monitoring.call_logs`.
8. FastAPI returns the response and telemetry to the Playground UI; Dashboard charts and Request History update immediately on the next query from MongoDB.
9. If a provider call fails (e.g., unreachable server or unconfigured API key), the Gateway catches `ProviderError`, records `status="error"` and `error_message` into `call_logs`, and returns structured failure details so failures are never silently lost.
