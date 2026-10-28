-- AXIOM PostgreSQL schema. This database contains PAPER FUNDS ONLY.
CREATE TABLE IF NOT EXISTS accounts (
  id integer PRIMARY KEY CHECK(id=1),
  cash numeric(22,8) NOT NULL CHECK(cash>=0),
  initial_cash numeric(22,8) NOT NULL DEFAULT 10000,
  realized_pnl numeric(22,8) NOT NULL DEFAULT 0,
  bot_enabled boolean NOT NULL DEFAULT false,
  emergency boolean NOT NULL DEFAULT false,
  last_scan_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS risk_settings (
  account_id integer PRIMARY KEY REFERENCES accounts(id),
  rules jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS markets (
  id text PRIMARY KEY,
  condition_id text NOT NULL,
  title text NOT NULL,
  slug text NOT NULL,
  description text NOT NULL DEFAULT '',
  category text NOT NULL,
  end_date timestamptz NOT NULL,
  yes_token_id text NOT NULL,
  no_token_id text NOT NULL,
  indicative_yes numeric(14,8),
  volume_24h numeric(22,6) NOT NULL DEFAULT 0,
  liquidity numeric(22,6) NOT NULL DEFAULT 0,
  active boolean NOT NULL DEFAULT true,
  closed boolean NOT NULL DEFAULT false,
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS markets_volume_idx ON markets(volume_24h DESC);
CREATE INDEX IF NOT EXISTS markets_category_idx ON markets(category);
CREATE TABLE IF NOT EXISTS quotes (
  token_id text PRIMARY KEY,
  market_id text NOT NULL REFERENCES markets(id),
  side text NOT NULL CHECK(side IN ('YES','NO')),
  best_bid numeric(16,8),
  best_ask numeric(16,8),
  bid_depth_usd numeric(22,8),
  ask_depth_usd numeric(22,8),
  book_hash text,
  book_timestamp timestamptz,
  fetched_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(market_id,side)
);
CREATE TABLE IF NOT EXISTS forecasts (
  account_id integer NOT NULL REFERENCES accounts(id),
  market_id text NOT NULL REFERENCES markets(id),
  fair_yes numeric(10,8) NOT NULL CHECK(fair_yes>0 AND fair_yes<1),
  rationale text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now(),
  last_bot_traded_at timestamptz,
  PRIMARY KEY(account_id, market_id)
);
CREATE TABLE IF NOT EXISTS watchlist (
  account_id integer NOT NULL REFERENCES accounts(id),
  market_id text NOT NULL REFERENCES markets(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(account_id, market_id)
);
CREATE TABLE IF NOT EXISTS positions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id integer NOT NULL REFERENCES accounts(id),
  market_id text NOT NULL REFERENCES markets(id),
  side text NOT NULL CHECK(side IN ('YES','NO')),
  shares numeric(24,10) NOT NULL CHECK(shares>0),
  cost_basis numeric(22,8) NOT NULL CHECK(cost_basis>0),
  opened_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(account_id,market_id,side)
);
CREATE TABLE IF NOT EXISTS paper_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id integer NOT NULL REFERENCES accounts(id),
  market_id text NOT NULL REFERENCES markets(id),
  side text NOT NULL CHECK(side IN ('YES','NO')),
  action text NOT NULL CHECK(action IN ('BUY','CLOSE','SETTLE')),
  source text NOT NULL CHECK(source IN ('MANUAL','BOT')),
  requested_amount numeric(22,8) NOT NULL DEFAULT 0,
  filled_notional numeric(22,8) NOT NULL,
  shares numeric(24,10) NOT NULL,
  avg_price numeric(16,10) NOT NULL,
  fee numeric(22,8) NOT NULL,
  realized_pnl numeric(22,8) NOT NULL DEFAULT 0,
  partial boolean NOT NULL DEFAULT false,
  book_timestamp timestamptz NOT NULL,
  book_hash text NOT NULL DEFAULT '',
  client_order_id text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS paper_orders_account_created_idx ON paper_orders(account_id,created_at DESC);
CREATE TABLE IF NOT EXISTS activity (
  id bigserial PRIMARY KEY,
  account_id integer REFERENCES accounts(id),
  kind text NOT NULL,
  message text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS activity_account_created_idx ON activity(account_id,created_at DESC);
CREATE TABLE IF NOT EXISTS equity_snapshots (
  id bigserial PRIMARY KEY,
  account_id integer NOT NULL REFERENCES accounts(id),
  equity numeric(22,8) NOT NULL,
  stale boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS login_failures (
  id bigserial PRIMARY KEY,
  ip_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS login_failures_ip_time_idx ON login_failures(ip_hash,created_at DESC);
