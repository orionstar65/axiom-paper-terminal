FROM python:3.12-slim
WORKDIR /app/ai-engine
COPY apps/ai-engine/ ./
RUN pip install --no-cache-dir -e .
COPY knowledge/ /app/knowledge/
ENV KNOWLEDGE_DIR=/app/knowledge
EXPOSE 8765
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8765"]
