# Review-2 Demonstration Guide & Viva Preparation — CloudLLM Monitor

**Project:** CloudLLM Monitor — Cloud-Based Generative AI Monitoring, Observability and Cost Optimization Platform  
**Course:** Cloud Infrastructure and Services (`25CS2206E`) | **Review:** Review-2 (9 December 2026)  
**University:** KLH University  
**Team Members:** A-DEERAJ (`2520030113`), K-MOHITH (`2520030520`)  
**Project Guide:** Dr. V. Sireesha, Professor, Department of CSE  

---

## 1. Pre-Demo Checklist (5 Minutes Before Review)

1. Confirm **MongoDB** is running on `localhost:27017`:
   ```powershell
   mongosh --eval "db.adminCommand('ping')" --quiet
   ```
2. Confirm **Ollama** is running and `llama3.2:latest` is available:
   ```powershell
   ollama list
   ```
3. Start the **FastAPI Backend** (Terminal 1):
   ```powershell
   cd backend
   .\.venv\Scripts\uvicorn.exe app.main:app --host 127.0.0.1 --port 8000
   ```
4. Start the **React Frontend** (Terminal 2):
   ```powershell
   cd frontend
   npm run dev
   ```
5. Open **`http://localhost:5173`** in your browser and confirm the sidebar status indicator shows both **MongoDB: Connected** (green) and **Ollama Local: Online** (cyan).

---

## 2. Exact Demonstration Sequence (Step-by-Step)

### Step 1: Dashboard Baseline (`/` — Dashboard Page)
- **What to Click:** Open `http://localhost:5173` (Dashboard).
- **What to Explain:**
  - Explain the problem statement: teams building Generative AI apps across multiple providers lack unified visibility into token usage, latency, failure rates, and estimated cost.
  - Point out the 5 KPI cards (Total AI Requests, Tokens Consumed, Estimated Cost, Average Response Time, Success Rate) and explain that **zero sample/mock numbers** are hardcoded—every metric comes live from MongoDB `llm_monitoring.call_logs` via aggregation pipelines.
  - Note the filter bar (Provider filter, Date range, Hourly/Daily granularity).

### Step 2: Live Local LLM Inference & Monitoring (`/playground` — AI Playground)
- **What to Click:**
  1. Click **AI Playground** in the left navigation bar.
  2. Verify **Ollama (Local)** shows **Ready** and `llama3.2:latest` is selected in the Model dropdown.
  3. Click one of the quick demo prompts (e.g., **Cloud Observability**) or type a custom question, then click **Send Prompt & Monitor**.
- **Expected Output:**
  - Loading spinner appears (`Running ollama (llama3.2:latest)...`).
  - Real AI-generated response from `llama3.2:latest` appears on the right.
  - Below the response, the **Captured Request Telemetry** panel displays:
    - Unique UUID `request_id`
    - Exact **Input Tokens** (`prompt_eval_count`) & **Output Tokens** (`eval_count`) labeled `Provider metadata`
    - Measured **Latency (ms)**
    - **Est. API Cost: `$0.00`** with the transparent note that local inference incurs zero API fees while local hardware/compute costs still apply.

### Step 3: Demonstrate Failure Tracking (`/playground` — Error Logging)
- **What to Click:**
  1. Still in **AI Playground**, click the **Google Gemini** provider card (which shows `No Key` if no paid key is loaded).
  2. Click **Send Prompt & Monitor**.
- **Expected Output:**
  - Structured error banner appears (`ConfigurationError: GEMINI_API_KEY is not configured in backend/.env...`).
  - Notice the confirmation: *"Failure was captured and persisted in MongoDB `call_logs`."*
  - **What to Explain:** Explain that production observability platforms must track failures just as reliably as successes so engineers can see error spikes and drop in success rate.

### Step 4: Observe Real-Time Dashboard Update (`/` — Dashboard Page)
- **What to Click:** Return to **Dashboard** (or click **Refresh**).
- **Expected Output:**
  - Total AI Requests, Tokens Consumed, Average Response Time, Success Rate (`Successful vs Failed` Donut), Failure Tracking panel, Token Usage Over Time area chart, and Recent Request History table all update immediately from the new MongoDB records.
  - Click any row in **Recent Request History** to display the captured request telemetry modal.

### Step 5: Audit Trail, Privacy & Export (`/history` — Request History)
- **What to Click:**
  1. Click **Request History**.
  2. Demonstrate filtering by **Status = Failed** or searching by model name (`llama3.2`).
  3. Click a row to show the full JSON MongoDB document (`prompt_sha256`, `prompt_logging_mode`, `token_source`, `billing_note`).
  4. Click **Export CSV** or **Export JSON** to download the audit log, and click **Snapshot to S3** to explain how S3 export integrates with IAM roles in AWS.

### Step 6: Provider Comparison & Configurable Pricing (`/comparison` & `/settings`)
- **What to Click:**
  1. Click **Provider Comparison** to show latency profiles (`Fastest / Average / Slowest`), model-level metrics, and the configured cost rate card per 1M tokens.
  2. Click **Settings** to demonstrate:
     - Server-side credential status (never exposing secret keys to frontend).
     - Prompt Privacy Policy (`preview` vs `metadata_only` vs `full`).
     - Live editable model pricing (`(Input × InputRate + Output × OutputRate) / 1,000,000`).

### Step 7: Verify MongoDB Directly (`mongosh`)
- **What to Show (Terminal):**
  ```powershell
  mongosh llm_monitoring --eval "db.call_logs.find({}, {request_id:1, provider:1, model:1, input_tokens:1, output_tokens:1, latency_ms:1, status:1, _id:0}).sort({timestamp:-1}).limit(5).pretty()"
  ```
- **Expected Output:** Shows the exact documents just created during the live demo inside `llm_monitoring.call_logs`.

---

## 3. Important Viva Questions & Answers

1. **Q: Why does CloudLLM Monitor exist if tools like ChatGPT already exist?**  
   **A:** CloudLLM Monitor does not train or replace LLMs. It acts as an **AI Gateway and observability layer** sitting between applications and multiple AI providers (Ollama, Gemini, OpenAI) to track latency, token usage, failures, and estimated costs in one centralized place.

2. **Q: How do you measure token counts accurately?**  
   **A:** We prioritize real metadata returned by the provider—for Ollama, `prompt_eval_count` (input tokens) and `eval_count` (output tokens); for Gemini, `usageMetadata`; for OpenAI, `usage`. Only if a provider omits token counts do we fall back to our documented `chars_div_4_ceil` (`ceil(len(text) / 4)`) estimator and explicitly flag `tokens_estimated: true` in MongoDB and the UI.

3. **Q: How is estimated cost calculated, and why does Ollama show `$0.00`?**  
   **A:** We use `Estimated Cost = (Input Tokens * Input Price + Output Tokens * Output Price) / 1,000,000` with rates loaded from `pricing_config.json` (and optional MongoDB overrides). For Ollama local inference, API fees are `$0.00`, while the UI explicitly reminds users that local hardware, RAM/GPU, and electricity costs still apply. Cloud estimates are clearly labeled as estimates rather than official billing invoices.

4. **Q: How do you protect sensitive user prompts and API keys?**  
   **A:** API keys (`GEMINI_API_KEY`, `OPENAI_API_KEY`) live only in `backend/.env` and are never returned to the frontend or stored in MongoDB. Prompts pass through `sanitize_prompt_for_storage()`, which computes a `SHA-256` hash (`prompt_sha256`) and supports `metadata_only`, `preview`, or `full` logging modes.

5. **Q: Why did you choose MongoDB over a rigid relational table for `call_logs`?**  
   **A:** Different LLM providers emit slightly different metadata and optional error fields. MongoDB's flexible document model stores uniform core telemetry alongside optional error/metadata fields cleanly, while compound indexes (`provider + timestamp`, `status + timestamp`) and MongoDB Aggregation Pipelines power fast dashboard analytics.

6. **Q: How is this project architected for AWS deployment?**  
   **A:** We containerize the stack with `Dockerfile` and `docker-compose.yml` for **Amazon EC2** inside an **Amazon VPC** (restricting MongoDB `27017` internally), attach a least-privilege **AWS IAM Role** to EC2, format backend logs as JSON for **Amazon CloudWatch**, and integrate `boto3` for exporting report snapshots to **Amazon S3**.

7. **Q: What happens when a provider fails or is misconfigured?**  
   **A:** The FastAPI AI Gateway catches `ProviderError` and unexpected exceptions, records `latency_ms`, `status="error"`, `error_type`, and `error_message`, inserts the record into `llm_monitoring.call_logs`, and returns structured diagnostics so failures remain visible in Failure Tracking and Request History.
