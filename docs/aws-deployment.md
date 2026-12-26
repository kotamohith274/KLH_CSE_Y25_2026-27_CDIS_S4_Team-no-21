# AWS Deployment & Cloud Operations Guide — CloudLLM Monitor

**Project:** CloudLLM Monitor (Cloud-Based Generative AI Monitoring, Observability and Cost Optimization Platform)  
**Course:** Cloud Infrastructure and Services (`25CS2206E`) — KLH University  
**Team:** A-DEERAJ (`2520030113`), K-MOHITH (`2520030520`)  
**Project Guide:** Dr. V. Sireesha, Professor, Department of CSE  

> **Important Note:** No live AWS resources are provisioned automatically by this repository so that zero AWS credits are consumed without explicit approval. All container definitions, IAM templates, CloudWatch logging modes, and S3 export hooks below are deployment-ready for your AWS account.

---

## 1. AWS Architecture Mapping

| AWS Service | Role in CloudLLM Monitor |
| :--- | :--- |
| **Amazon VPC** | Provides network isolation with public subnets for web/ALB access and private security group rules isolating MongoDB port `27017` and Ollama port `11434`. |
| **Amazon EC2** | Hosts the containerized FastAPI backend, React/Nginx frontend, and MongoDB Community Server (or connects to a dedicated MongoDB instance). |
| **Amazon CloudWatch** | Collects structured JSON backend logs (`CLOUDWATCH_ENABLED=true`) and host CPU/RAM/disk/network metrics via the CloudWatch Agent. |
| **Amazon S3** | Stores exported JSON audit reports pushed from `/api/logs/export-s3` (or the "Snapshot to S3" button in Request History) and automated MongoDB backups (`mongodump`). |
| **AWS IAM** | Grants the EC2 instance an IAM Instance Profile with least-privilege permissions (`logs:*`, `s3:PutObject`, `s3:GetObject`) without embedding static AWS keys in `.env`. |
| **Application Load Balancer (Optional)** | Terminates HTTPS/TLS (`443`) with ACM certificates and forwards HTTP traffic to EC2 instances across Availability Zones. |

---

## 2. Recommended IAM Role Policy (EC2 Instance Profile)

Attach an IAM Role (`CloudLLMMonitorEC2Role`) to the EC2 instance with a least-privilege inline policy scoped to your bucket and CloudWatch log group:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "CloudLLMReportExportsToS3",
      "Effect": "Allow",
      "Action": [
        "s3:PutObject",
        "s3:GetObject",
        "s3:ListBucket"
      ],
      "Resource": [
        "arn:aws:s3:::YOUR_BUCKET_NAME",
        "arn:aws:s3:::YOUR_BUCKET_NAME/cloudllm-monitor/*"
      ]
    },
    {
      "Sid": "CloudLLMCloudWatchLogs",
      "Effect": "Allow",
      "Action": [
        "logs:CreateLogGroup",
        "logs:CreateLogStream",
        "logs:PutLogEvents",
        "logs:DescribeLogStreams"
      ],
      "Resource": "arn:aws:logs:ap-south-1:YOUR_ACCOUNT_ID:log-group:/cloudllm-monitor/*"
    }
  ]
}
```

---

## 3. Amazon VPC & Security Group Baseline

1. **VPC CIDR:** `10.0.0.0/16` with Public Subnet (`10.0.1.0/24`) and Private Subnet (`10.0.2.0/24`).
2. **EC2 Security Group Inbound Rules:**
   - Port `80` / `443` (HTTP/HTTPS): Allowed from `0.0.0.0/0` (or ALB Security Group only when using an ALB).
   - Port `22` (SSH): Restricted strictly to your admin/university IP (`YOUR_IP/32`).
   - Port `8000` (FastAPI): Internal only (proxied through Nginx on port `80`).
   - Port `27017` (MongoDB): Restricted strictly to VPC internal / Docker bridge network (`10.0.0.0/16`) — never open `27017` publicly!

---

## 4. Deploying on Amazon EC2 with Docker Compose

1. Launch an Ubuntu 24.04 EC2 instance (e.g., `t3.medium` or `t3.large` if running Ollama locally on CPU, or `g4dn.xlarge` for GPU inference).
2. Attach the `CloudLLMMonitorEC2Role` IAM Instance Profile.
3. SSH into the instance and install Docker & Docker Compose:

```bash
sudo apt-get update && sudo apt-get install -y docker.io docker-compose-v2 git
sudo usermod -aG docker $USER
newgrp docker
```

4. Clone the repository and configure environment variables:

```bash
git clone <your-repo-url> CloudLLM-Monitor
cd CloudLLM-Monitor
cp .env.example .env
```

5. Edit `.env` on the EC2 instance (never commit `.env` to Git):

```env
ENVIRONMENT=production
AWS_REGION=ap-south-1
AWS_S3_BUCKET=your-cloudllm-reports-bucket
AWS_S3_PREFIX=cloudllm-monitor/exports/
CLOUDWATCH_ENABLED=true
CLOUDWATCH_LOG_GROUP=/cloudllm-monitor/backend
# Optional cloud provider keys:
GEMINI_API_KEY=
OPENAI_API_KEY=
```

6. Build and launch the stack:

```bash
docker compose up -d --build
```

7. Verify containers are running:

```bash
docker compose ps
curl http://localhost:8000/api/health
```

---

## 5. Amazon CloudWatch Logs Integration

When `CLOUDWATCH_ENABLED=true` is set in `.env`, `backend/app/services/monitoring/logger.py` formats every backend log entry as structured JSON (`timestamp`, `level`, `logger`, `message`) ready for CloudWatch Logs ingestion:

1. Install `amazon-cloudwatch-agent` on the EC2 host or configure Docker's `awslogs` logging driver in `docker-compose.yml`:

```yaml
logging:
  driver: awslogs
  options:
    awslogs-region: ap-south-1
    awslogs-group: /cloudllm-monitor/backend
    awslogs-create-group: "true"
```

2. Create CloudWatch Alarms on:
   - EC2 `CPUUtilization > 80%`
   - Custom metric filter matching `"status=error"` in `/cloudllm-monitor/backend` to trigger SNS alerts on LLM provider outages.

---

## 6. Amazon S3 Backup & Report Export

- **On-Demand Snapshot from UI/API:** Clicking **Snapshot to S3** on the **Request History** page triggers `POST /api/logs/export-s3`. Using `boto3` and the EC2 IAM Role, the backend uploads `call_logs_YYYYMMDDTHHMMSSZ.json` to `s3://<AWS_S3_BUCKET>/cloudllm-monitor/exports/`.
- **Scheduled MongoDB Backup Cron (EC2):**

```bash
0 2 * * * docker exec cloudllm-mongodb mongodump --db llm_monitoring --archive=/tmp/llm_monitoring.archive --gzip && aws s3 cp /tmp/llm_monitoring.archive s3://YOUR_BUCKET_NAME/backups/llm_monitoring_$(date +\%F).archive.gz
```
