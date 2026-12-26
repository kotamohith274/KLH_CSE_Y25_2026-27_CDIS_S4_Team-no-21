# CloudLLM Monitor

**Cloud-Based Generative AI Monitoring, Observability and Cost Optimization Platform**

> **Course:** Cloud Infrastructure and Services (`25CS2206E`) | **Academic Year:** 2026–2027  
> **University:** KLH University | **Review:** Review-2 (9 December 2026)  
> **Team Members:** A-DEERAJ (`2520030113`), K-MOHITH (`2520030520`)  
> **Project Guide:** Dr. V. Sireesha, Professor, Department of CSE  

---

## 1. Project Description

**CloudLLM Monitor** is a centralized Generative AI observability, telemetry, and cost optimization platform. Rather than replacing LLMs or training custom models, it functions as a unified **AI Gateway and monitoring control plane** that routes user prompts across local and cloud AI providers (**Ollama**, **Google Gemini**, and **OpenAI**), captures real request metadata in **MongoDB**, and surfaces live analytics through an interactive **React + Tailwind + Recharts** dashboard.

---

## 2. Problem Statement

Modern engineering teams and student developers increasingly integrate multiple Large Language Models (local models via Ollama alongside cloud APIs such as Gemini and OpenAI). Without a centralized observability layer:
- Token consumption (`input_tokens`, `output_tokens`) is fragmented across provider dashboards.
- Latency spikes, silent failures, and misconfigurations go untracked.
- Estimated API costs are difficult to forecast and compare against zero-fee local inference.
- Sensitive prompts and credentials risk accidental leakage when not governed by structured gateway logging.

---

## 3. Objectives

1. Provide a unified **AI Playground** supporting local inference (**Ollama / `llama3.2:latest`**) and optional cloud providers (**Google Gemini**, **OpenAI**).
2. Capture end-to-end request telemetry (**unique `request_id`, tokens, latency, status, error details, timestamp**) in **MongoDB (`llm_monitoring.call_logs`)** for both successful and failed requests.
3. Implement **configurable API cost estimation** (`(Input Tokens * Input Price + Output Tokens * Output Price) / 1,000,000`) while clearly distinguishing estimates from official billing and highlighting `$0.00` API cost for local Ollama compute.
4. Deliver a responsive dark-navy monitoring dashboard backed strictly by real MongoDB aggregations (never hardcoded sample data).
5. Prepare containerized deployment artifacts (`Dockerfile`, `docker-compose.yml`) and AWS architecture documentation (**EC2, CloudWatch, S3, IAM, VPC**).

---

## 4. Core Features

- **AI Playground:** Select provider & model, configure temperature/max tokens, submit prompts, inspect real responses, and view immediate request telemetry or failure logs.
- **Real-Time Telemetry & Failure Tracking:** Captures exact Ollama `prompt_eval_count` / `eval_count`, falls back to documented `chars_div_4_ceil` estimation when metadata is absent (clearly marked `[Est]`), and persists failed requests with categorized `error_type` and `error_message`.
- **Interactive Dashboard:** KPI summary cards, token consumption over time (`AreaChart`), provider-wise usage & cost comparisons (`BarChart`), reliability distribution (`PieChart`), failure breakdown, and clickable recent logs.
- **Request History & Audit Export:** Searchable, paginated log viewer with JSON document inspection, CSV/JSON downloads, and optional Amazon S3 report snapshots.
- **Provider Comparison & Configurable Settings:** Side-by-side latency/reliability comparisons, editable pricing per 1M tokens, and configurable prompt privacy modes (`preview`, `metadata_only`, `full`).

---

## 5. Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 18, Vite, Tailwind CSS, Recharts, Lucide Icons |
| **Backend** | Python 3.14, FastAPI, Pydantic / Pydantic Settings, HTTPX, Uvicorn |
| **Database** | MongoDB Community Server, PyMongo |
| **AI Providers** | Ollama (`llama3.2:latest`), Google Gemini API (optional), OpenAI API (optional) |
| **Testing & Docs** | Pytest, ReportLab (PDF generation) |
| **Deployment** | Docker, Docker Compose, Nginx, AWS EC2, CloudWatch, S3, IAM, VPC |

---

## 6. Architecture Overview

```text
User / Developer Browser
        │
        ▼
React + Tailwind + Recharts Frontend (Port 5173)
        │  (/api/*)
        ▼
FastAPI Backend + AI Gateway (Port 8000)
        ├──► Ollama Local Server (localhost:11434)
        ├──► Google Gemini API (Optional, key in .env)
        └──► OpenAI API (Optional, key in .env)
        │
        ▼
Token Resolver + Cost Calculator + Privacy Sanitizer
        │
        ▼
MongoDB Community Server (llm_monitoring.call_logs)
        │
        ▼
Analytics Aggregations & Audit Export (JSON / CSV / Optional S3)
```

For full diagrams and AWS mapping, see [docs/architecture.md](docs/architecture.md), [docs/database-design.md](docs/database-design.md), and [docs/aws-deployment.md](docs/aws-deployment.md).

---

## 7. Installation & Setup

### Prerequisites
- **Python 3.12+** (tested on Python 3.14)
- **Node.js 20+** and `npm`
- **MongoDB Community Server** running on `mongodb://localhost:27017`
- **Ollama** installed locally with `llama3.2:latest` (`ollama pull llama3.2`)

### Backend Setup

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
copy .env.example .env
```

*(Optional)* Add `GEMINI_API_KEY` or `OPENAI_API_KEY` in `backend/.env` if you wish to test cloud APIs. Never commit `.env` or expose keys in frontend code.

### Frontend Setup

```powershell
cd frontend
npm install
```

---

## 8. Execution Instructions

### Run Locally (Development Mode)

1. **Ensure MongoDB & Ollama are active:**
   ```powershell
   mongosh --eval "db.adminCommand('ping')" --quiet
   ollama list
   ```
2. **Start FastAPI Backend (Terminal 1):**
   ```powershell
   cd backend
   .\.venv\Scripts\uvicorn.exe app.main:app --host 127.0.0.1 --port 8000 --reload
   ```
3. **Start React Frontend (Terminal 2):**
   ```powershell
   cd frontend
   npm run dev
   ```
4. **Access the Application:**
   - **Frontend Dashboard:** `http://localhost:5173`
   - **Backend API Docs (Swagger):** `http://127.0.0.1:8000/docs`
   - **Health Endpoint:** `http://127.0.0.1:8000/api/health`

### Run Automated Tests

```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest -v
```

### Run via Docker Compose

```bash
cp .env.example .env
docker compose up -d --build
```

---

## 9. Documentation & Review-2 Deliverables

- **System Architecture:** [docs/architecture.md](docs/architecture.md)
- **MongoDB Database Design:** [docs/database-design.md](docs/database-design.md)
- **AWS Deployment Guide:** [docs/aws-deployment.md](docs/aws-deployment.md)
- **Review-2 Demo & Viva Guide:** [docs/review2-demo-guide.md](docs/review2-demo-guide.md)
- **Academic Project Description (Markdown & PDF):** [docs/project-description.md](docs/project-description.md) | [docs/project-description.pdf](docs/project-description.pdf)
- **Live Screenshots:** `screenshots/`
