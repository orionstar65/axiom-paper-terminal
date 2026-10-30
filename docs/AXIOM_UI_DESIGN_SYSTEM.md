# Axiom Interface — UI System & Visual QA

Updated: 2026-10-29

## Design principles

Axiom is a focused research terminal, not a decorative crypto landing page. The interface favors hierarchy, data legibility, predictable actions, and explicit Paper Trading safety.

- Background: near-black neutral navy; panels are slightly lighter than the workspace.
- Accent: restrained mint for active navigation and safe/positive states, not for every container.
- Information: display exact numerical values; keep model predictions clearly marked experimental.
- Controls: consistent 9–11px corner radii, 36–42px targets, visible focus states and accessible labels.
- Typography: DM Sans for interface text, Space Grotesk for large headings and metrics.
- Dense information: tables scroll horizontally rather than forcing page-wide overflow.

## Desktop structure

1. Fixed-width left navigation, top workspace header, compact paper-only context strip, then data.
2. Dashboard begins with four Paper Account KPIs; charts, Market Radar, Bot status and Activity below.
3. Axiom Copilot is opened from the header's "Ask Axiom AI" button.
4. At viewport widths **1480px and above**, the Copilot docks beside the main workspace and supports resizing to 350–600px. The dashboard responds with a two-column KPI layout rather than overflowing.
5. Below 1480px, Copilot becomes an accessible overlay drawer with a separate click-to-close scrim. At 750px or below, a floating AI launcher replaces the header entry.
6. At 480px and below, the AI panel fills the viewport, with Chat composer pinned to the bottom.

## Copilot information architecture

- **Chat:** persistent conversations, contextual onboarding prompts, role-labeled messages, Markdown/GFM and Mermaid, verified analytics result cards, and Fast/Deep model switching.
- **Tools → Analytics:** reviewed read-only reports shown as a list of quick actions.
- **Tools → Actions:** selected market, side, paper stake and a server-checked approval preview.
- **Tools → Research:** model status, probability/Chronos research and advisory monitoring.
- **Settings:** LAN adapter endpoint, model selection, teaching level and retrieval toggles, grouped into Connection, Models, and Behavior.

## Manual visual QA checklist (browser)

- Width **1920 / 1600**: docked Copilot; resize from left rail; no table or chart covers the AI pane.
- Width **1440 / 1280 / 1024**: Copilot opens as overlay; scrim closes it; dashboard does not lose layout width.
- Width **768 / 390**: nav collapses; terminal controls remain accessible; AI panel occupies an appropriate drawer/full screen; composer remains visible with on-screen keyboard.
- Check long market titles, large money amounts, empty Positions, empty Chat, 10+ Chat messages, wide SQL result tables, code blocks, Mermaid, research alerts and failed connection errors.
- Check focus visibility and keyboard Tab navigation. Escape closes the AI panel.
- Confirm Login remains usable, Paper Buy/Close confirmation still works, and Emergency Stop remains visible.
- Confirm AI launch works after login and hides when signed out.
- Confirm dark colors, text, table rows, tags and error colors are legible without zooming.
- Confirm AI Settings keep selected models; conversations show after refresh.
- Explicitly confirm the app says **PAPER ONLY** and that AI proposals require separate approval.

## Test scope

The GitHub CI checks JavaScript syntax and Next.js production compilation, plus domain and Python tests. **It does not run a browser-based screenshot comparison.** The manual visual QA above, actual Docker startup and Ollama integration still need deployment verification.
