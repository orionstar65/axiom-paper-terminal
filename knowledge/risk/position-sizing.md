# Position Sizing and Risk Management
Level: Beginner.

**Position Sizing** determines how much virtual capital to allocate to a setup. **Exposure** is the amount at risk across open Positions. **Drawdown** is the decline from a previous Equity peak.

For a binary YES contract, the worst-case loss on an unhedged long position can approach its entire cost plus Fees. The model-estimated Fair Probability may be wrong; a small Position Size limits the harm from uncertain forecasts.

Example: a $10,000 Paper Account using a $25 stake puts roughly 0.25% of starting virtual capital into the contract before Fees. This fraction is not itself a guaranteed maximum portfolio loss if other Positions exist.

Axiom enforces Maximum Stake, per-market Exposure, cash reserve and loss controls in the server-side Risk Engine. AI cannot bypass those rules.

References: https://www.finra.org/investors/investing/investment-products and https://www.investor.gov/
