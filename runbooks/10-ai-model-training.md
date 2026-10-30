# Runbook 10 — AI Research Models

Axiom remains paper-only. Gemma serves educational Chat, LightGBM is an optional locally trained event classifier, and Chronos-2 is an optional contract-price forecast tool (NOT a YES outcome model).

## Historical dataset
Keep the Axiom worker running. Its authenticated research pass samples live YES CLOB books and attempts to verify closed outcomes against Gamma. This produces biased, incomplete data; it is not a historical backfill.

On Axiom host with PostgreSQL migrations applied and apps/web/.env.local configured:
    npm run ai:export-training -- ./axiom-training.csv

The exporter uses scheduled market end_date as a proxy for resolution timing; it is not guaranteed to match actual resolution. Review this limitation before using performance results.

## Train a local LightGBM artifact
On GPU host in apps/ai-engine:
    python3 -m venv .venv
    source .venv/bin/activate
    python -m pip install -e '.[ml]'
    python -m app.train /secure/axiom-training.csv /secure/models/axiom-lightgbm.joblib

The trainer requires 90+ distinct verified event labels, disjoint chronological training/calibration/test partitions with both classes represented, and reports holdout Brier and Log Loss against market-implied baseline probabilities. Model quality is NOT guaranteed.

Install only your own trusted joblib artifacts. Configure AI_MODEL_DIR to the directory containing axiom-lightgbm.joblib and restart the AI Engine. Without a trained model, prediction returns 503 and the UI must display unavailable.

## Chronos-2 (optional)
Build with AI_INSTALL_CHRONOS=1, configure local CHRONOS_MODEL_PATH weights and NVIDIA GPU access. Model weights are not bundled or auto-downloaded. The forecasting API needs at least 32 contract-price observations and predicts prices/Volatility, not event resolution.

Review historical coverage, selection and lookahead bias, fee/spread costs and out-of-sample validation before treating output as meaningful. Never use it to bypass the Node.js Risk Engine.

References: https://github.com/amazon-science/chronos-forecasting and https://lightgbm.readthedocs.io/ and https://docs.polymarket.com/
