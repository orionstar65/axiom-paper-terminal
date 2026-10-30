# Expected Value, Probability Calibration and Fees
Level: Intermediate.

**Expected Value (EV)** is the probability-weighted average payoff over many comparable decisions. For a binary $1 payout and a YES contract purchased at $0.62, estimated gross EV per share is Fair YES Probability minus $0.62. If a genuinely calibrated estimate is 0.70, gross Edge is $0.08 before Fees and Slippage.

But the critical phrase is **genuinely calibrated**. An LLM saying it is 70% confident does not constitute a validated forecast. **Calibration** means that events estimated around 70% should, over an appropriate independent sample, resolve YES roughly 70% of the time. Backtesting requires holdout samples and checks for Regime Change.

Axiom currently treats AI forecast output as Research Only. An approved Paper Action still requires a fresh CLOB quote and deterministic Risk validation.

Practice: compute gross Edge at Ask 0.59 and Fair YES 0.61, then subtract a 0.005 fee estimate.

References: https://www.finra.org/investors and https://docs.polymarket.com/
