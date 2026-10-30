# LightGBM, Chronos-2 and Language Models in Axiom
Level: Intermediate.

**Gemma** is a Language Model used for explanations, evidence summaries and educational Chat. Its self-reported confidence is not a calibrated financial forecast.

**LightGBM** is a supervised tabular classifier. Given enough point-in-time features and independently verified YES/NO labels, it can be trained to produce event outcome probability estimates. Its usefulness must be evaluated out of sample.

**Chronos-2** is a Time Series Foundation Model. It can forecast possible contract-price trajectories or Volatility. A forecast that the market price rises does NOT imply the event resolves YES.

**Risk Engine** means the deterministic Node.js checks for Position Size, market eligibility, quote freshness, Exposure and emergency stop. It is authoritative; models cannot bypass it.

Sources: https://github.com/amazon-science/chronos-forecasting and https://lightgbm.readthedocs.io/ and https://docs.polymarket.com/
