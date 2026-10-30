# Runbook 09 — LAN Axiom + AI Engine

## Deployment model

- Axiom application host: Docker Compose db + migrate + web + worker.
- AI GPU host (Ubuntu/Linux): separate FastAPI container; reuses the already installed Ollama service (Gemma).
- Only the Axiom application host should reach AI Engine TCP 8765. Do not expose AI services or PostgreSQL to the internet.

## GPU / Ollama host

Ensure Ollama works locally: curl http://127.0.0.1:11434/api/tags
Generate a 32-byte secret, e.g. openssl rand -hex 32. Put it in deploy/ai/.env:

  AI_SHARED_TOKEN=THE_SAME_SECRET_AS_AXIOM_HOST
  OLLAMA_BASE_URL=http://127.0.0.1:11434

Start from repository root:

  docker compose --env-file deploy/ai/.env -f deploy/ai/compose.yaml up --build -d

Check health on GPU host: curl http://127.0.0.1:8765/v1/health
Check authenticated model discovery with Authorization: Bearer YOUR_TOKEN. Do not include the token in shell history on shared devices.

## Axiom application host

Copy root .env.example to .env and set all four existing secrets. Add:
  AI_ENGINE_URL=http://AI_GPU_SERVER_LAN_IP:8765
  AI_SHARED_TOKEN=THE_SAME_SECRET_AS_GPU_HOST
  WEB_BIND_IP=127.0.0.1
  DB_BIND_IP=127.0.0.1

For access from other LAN clients, change WEB_BIND_IP to the Axiom host LAN IP and secure access with HTTPS. Avoid HTTP for session cookies and credentials. In a trusted, isolated testing LAN only, AXIOM_SECURE_COOKIES=false permits HTTP sessions but transmits credentials without TLS; never enable for untrusted networks.

Run: docker compose up --build -d
Check: docker compose ps; docker compose logs -f web worker
Open https://your-axiom-host (via TLS reverse proxy) or http://localhost:3000 on the host. Sign in, open AI Copilot -> Settings, test the connection and refresh installed Ollama models.

## Notes

- AI Engine URL must be a private IPv4 address or localhost. Within Docker, localhost is the web container, not the GPU host.
- Authentication token must remain server-side. Ollama can remain bound to 127.0.0.1 on the GPU host because FastAPI uses host networking.
- AI Engine not reachable? Copilot should show a connection error; existing paper trading continues independently.
- The optional LightGBM training and inference code is implemented, but no trained model artifact is bundled. Chronos-2 requires separately installed dependencies, weights, and GPU setup. See runbooks/10-ai-model-training.md.
- Persistent chat, approved Paper Action Cards, SQL report planning and read-only analytics are implemented. There is no arbitrary SQL execution, no auto-executing AI tools and no real-money trading.
- For LAN HTTPS access via Caddy instead of plain HTTP, see runbooks/11-lan-tls-and-ai-safety.md.
