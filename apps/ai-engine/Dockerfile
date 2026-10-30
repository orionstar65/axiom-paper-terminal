FROM python:3.12-slim
WORKDIR /app/ai-engine
COPY apps/ai-engine/ ./
RUN apt-get update && apt-get install -y --no-install-recommends libgomp1 && rm -rf /var/lib/apt/lists/*
ARG AI_INSTALL_ML=1
RUN if [ "$AI_INSTALL_ML" = "1" ]; then pip install --no-cache-dir -e ".[ml]"; else pip install --no-cache-dir -e .; fi
ARG AI_INSTALL_CHRONOS=0
RUN if [ "$AI_INSTALL_CHRONOS" = "1" ]; then pip install --no-cache-dir -e ".[chronos]"; fi
COPY knowledge/ /app/knowledge/
ENV KNOWLEDGE_DIR=/app/knowledge
EXPOSE 8765
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8765"]
