ALTER TABLE market_book_history ADD COLUMN IF NOT EXISTS volume24h numeric(22,6);
ALTER TABLE market_book_history ADD COLUMN IF NOT EXISTS liquidity numeric(22,6);
