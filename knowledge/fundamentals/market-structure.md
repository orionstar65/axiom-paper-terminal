# Market Structure, Bid, Ask and Spread
Level: Beginner. Educational; not a trading signal.

An **Order Book** lists buy and sell interest at different prices. **Bid** is the best offered buying price, **Ask** is the best offered selling price, and **Spread** is Ask minus Bid. A Market Order generally crosses the Spread; a Limit Order seeks a particular price but may not fill.

Example: Bid $0.44 and Ask $0.47 gives a $0.03 Spread, which is three percentage points of payout probability in a binary contract. An apparent Edge of 2 percentage points is weaker than the execution cost, before Fees.

Axiom simulates book-depth fills rather than assuming all shares execute at the top price. Every new paper Buy must pass live-book freshness and liquidity checks.

Practice: calculate Spread and estimated cash cost for buying 100 shares when Ask is $0.65.

Sources: https://docs.polymarket.com/ and https://www.investor.gov/introduction-investing/investing-basics/investment-products/stocks
