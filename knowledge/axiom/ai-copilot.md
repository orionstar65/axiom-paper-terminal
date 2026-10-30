# Axiom AI Copilot — User Guide
Level: Beginner.

The right-side **AI Copilot** supports Markdown explanations, Mermaid diagrams, persistent conversations, a contextual Question Bank, read-only analytics and Paper Action preview cards.

**AI Settings** let you configure the internal AI Engine LAN URL, Fast/Deep Ollama model, Teaching Level and retrieval permissions. The shared API token remains server-side in environment variables.

**Analytics Tools** run reviewed, read-only SQL templates against the Paper Trading PostgreSQL ledger. Source SQL, timestamps and values are displayed so you can inspect how a result was calculated.

**Action Cards** require an explicit user approval; the server re-fetches the live CLOB Order Book and enforces Risk Controls before executing a virtual order. Proposals expire. This first implementation does not let an LLM directly call trading tools.

Prediction endpoints require a locally trained LightGBM artifact and fresh feature data. Without enough verified history, no probability prediction can be produced.

See docs/AXIOM_AI_IMPLEMENTATION_PLAN.md, runbooks/09-lan-ai.md.
