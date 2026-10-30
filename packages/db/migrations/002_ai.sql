-- AI additions; paper-only; safe to rerun
CREATE TABLE IF NOT EXISTS ai_settings (
 account_id integer PRIMARY KEY REFERENCES accounts(id),
 engine_url text NOT NULL DEFAULT '',
 fast_model text NOT NULL DEFAULT 'gemma4:e4b',
 deep_model text NOT NULL DEFAULT 'gemma4:26b',
 teaching_level text NOT NULL DEFAULT 'beginner' CHECK(teaching_level IN ('beginner','intermediate','advanced')),
 knowledge_enabled boolean NOT NULL DEFAULT true,
 analytics_enabled boolean NOT NULL DEFAULT true,
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS ai_conversations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 account_id integer NOT NULL REFERENCES accounts(id),
 title text NOT NULL DEFAULT 'New conversation',
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ai_conversations_recent_idx ON ai_conversations(account_id,updated_at DESC);
CREATE TABLE IF NOT EXISTS ai_messages (
 id bigserial PRIMARY KEY,
 conversation_id uuid NOT NULL REFERENCES ai_conversations(id) ON DELETE CASCADE,
 role text NOT NULL CHECK(role IN ('user','assistant')),
 content text NOT NULL,
 source_refs jsonb NOT NULL DEFAULT '[]'::jsonb,
 model text NOT NULL DEFAULT '',
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ai_messages_history_idx ON ai_messages(conversation_id,id);
CREATE TABLE IF NOT EXISTS ai_action_proposals (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 account_id integer NOT NULL REFERENCES accounts(id),
 market_id text NOT NULL REFERENCES markets(id),
 action text NOT NULL CHECK(action IN ('BUY','CLOSE')),
 side text NOT NULL CHECK(side IN ('YES','NO')),
 stake numeric(18,2),
 status text NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','EXECUTING','EXECUTED','REJECTED','EXPIRED')),
 preview jsonb NOT NULL DEFAULT '{}'::jsonb,
 client_order_id text NOT NULL UNIQUE,
 order_id uuid REFERENCES paper_orders(id),
 error text NOT NULL DEFAULT '',
 expires_at timestamptz NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ai_action_proposals_idx ON ai_action_proposals(account_id,status,created_at DESC);
CREATE TABLE IF NOT EXISTS market_book_history (
 id bigserial PRIMARY KEY,
 market_id text NOT NULL REFERENCES markets(id),
 side text NOT NULL CHECK(side IN ('YES','NO')),
 best_bid numeric(16,8),
 best_ask numeric(16,8),
 bid_depth_usd numeric(22,8),
 ask_depth_usd numeric(22,8),
 book_timestamp timestamptz NOT NULL,
 fetched_at timestamptz NOT NULL DEFAULT now(),
 book_hash text,
 UNIQUE(market_id,side,book_timestamp,book_hash)
);
CREATE INDEX IF NOT EXISTS market_book_history_recent_idx ON market_book_history(market_id,fetched_at DESC);
CREATE TABLE IF NOT EXISTS ai_event_labels (
 market_id text PRIMARY KEY REFERENCES markets(id),
 resolved_yes boolean NOT NULL,
 verified_at timestamptz NOT NULL DEFAULT now(),
 source text NOT NULL DEFAULT 'Polymarket Gamma definitive 1/0'
);
CREATE TABLE IF NOT EXISTS ai_prediction_audit (
 id bigserial PRIMARY KEY,
 market_id text NOT NULL REFERENCES markets(id),
 fair_yes numeric(10,8) CHECK(fair_yes>0 AND fair_yes<1),
 model_id text NOT NULL,
 model_version text NOT NULL DEFAULT '',
 status text NOT NULL DEFAULT 'RESEARCH',
 evidence jsonb NOT NULL DEFAULT '{}'::jsonb,
 observed_at timestamptz NOT NULL DEFAULT now()
);
