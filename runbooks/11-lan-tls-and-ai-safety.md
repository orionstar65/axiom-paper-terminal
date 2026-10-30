# Runbook 11 — Secure LAN AI Deployment

## TLS to the application
Set WEB_BIND_IP=127.0.0.1, DB_BIND_IP=127.0.0.1, AXIOM_SECURE_COOKIES=true in the Axiom host root .env.
Run:
    docker compose -f compose.yaml -f deploy/axiom/compose.tls.yaml up --build -d

Make axiom.lan resolve to the Axiom host IP on every client device, then use https://axiom.lan:8443 . Caddy tls internal creates a local CA. Export its root certificate from /data/caddy/pki/authorities/local/root.crt inside the Caddy container and explicitly trust it on intended LAN devices after verifying the fingerprint. Do NOT bypass browser certificate errors. Restrict TCP 8443 to your trusted LAN.

## AI GPU host
Run:
    docker compose --env-file deploy/ai/.env -f deploy/ai/compose.yaml up --build -d

Configure the SAME AI_SHARED_TOKEN on both hosts. Ollama can stay on http://127.0.0.1:11434 on the GPU host. Firewall AI Engine TCP 8765 so that only the Axiom host can reach it. Never expose AI or database ports publicly.

## Tool security
The browser does not receive the shared token or model credentials. The AI service does not hold paper-ledger write access or exchange keys. SQL analytics uses reviewed read-only query templates, not arbitrary model-generated SQL. Action Cards require explicit user approval and revalidation by the existing Node Risk Engine, with a 120-second proposal expiry. The Emergency Stop remains authoritative.

Knowledge documents are versioned Markdown indexed by local SQLite FTS5. This is keyword RAG, not embeddings. AI output is untrusted: Markdown raw HTML is disabled and Mermaid is rendered with strict options into inert SVG images.

Back up the PostgreSQL chat and account tables securely. A successful CI run is not proof of actual LAN deployment or usable historical predictive data.
