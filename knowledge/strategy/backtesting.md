# Backtesting, Walk-Forward Validation and Data Leakage
Level: Intermediate.

**Backtesting** evaluates a strategy on historical information. A valid test must not use evidence that was not available at the time a trade would have been placed. This is **Lookahead Bias**. Selecting only markets that later resolved cleanly causes **Selection Bias**.

For event models, separate training, calibration and final test events by chronological resolution date and by distinct event ID. Record the timestamp of every input feature, the actual outcome, Fees, Spread, Slippage and hypothetical Fill Depth.

A **Brier Score** measures squared error in probability estimates; lower is generally better. A model must be compared with the Market-Implied Probability and naive baselines. Good Backtest performance is no guarantee of forward profits.

Axiom's optional LightGBM trainer requires verified outcomes and point-in-time snapshots; it refuses tiny training sets. Research output does not authorize trading.

References: https://www.finra.org/investors and https://docs.polymarket.com/
