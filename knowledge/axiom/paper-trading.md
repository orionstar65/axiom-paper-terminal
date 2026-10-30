# Using Axiom safely

Axiom is a research and Paper Trading terminal. Market listings and order books come from public Polymarket endpoints. No exchange signing or real-money trading is included.

## Paper Trading workflow

1. Open Market Scanner and refresh market listings.
2. Inspect the market's official resolution rules, end date and live YES/NO Order Book.
3. Review Bid, Ask, Spread, Depth, and quote freshness.
4. If using the existing bot, enter your own Fair YES Probability and review the estimated Edge.
5. Prepare a Paper Trade. The Axiom Risk Engine validates stake, market/category eligibility, spread, stale book, liquidity and account limits.
6. Review Positions, Paper P&L and the Activity Log. Settlements require definitive, verified market outcomes.

## AI Copilot limits

Gemma can explain concepts and discuss supplied data, but it does not have an independently verified forecast model or live news feed. A plausible explanation is not a validated prediction. The initial Copilot cannot trade, change Risk settings, or execute SQL.

## Emergency Stop

Emergency Stop prevents new paper buys, but risk-reducing closes remain possible when sufficient fresh Order Book liquidity is available.

Reference: internal repository README.md and runbooks/04-risk-emergency.md.
