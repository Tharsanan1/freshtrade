PRAGMA foreign_keys = ON;

ALTER TABLE buy_requests ADD COLUMN recurrence TEXT NOT NULL DEFAULT 'one_time' CHECK (recurrence IN ('one_time', 'daily', 'weekly', 'monthly'));
ALTER TABLE buy_requests ADD COLUMN auto_approve INTEGER NOT NULL DEFAULT 0 CHECK (auto_approve IN (0, 1));

CREATE TABLE IF NOT EXISTS trade_ratings (
  id TEXT PRIMARY KEY,
  deal_id TEXT NOT NULL,
  rater_user_id TEXT NOT NULL,
  ratee_user_id TEXT NOT NULL,
  ratee_role TEXT NOT NULL CHECK (ratee_role IN ('seller', 'buyer', 'transporter')),
  score INTEGER NOT NULL CHECK (score BETWEEN 1 AND 5),
  comment TEXT,
  created_at TEXT NOT NULL,
  UNIQUE (deal_id, rater_user_id, ratee_user_id),
  FOREIGN KEY (deal_id) REFERENCES trade_deals(id) ON DELETE CASCADE,
  FOREIGN KEY (rater_user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (ratee_user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_trade_ratings_ratee ON trade_ratings(ratee_user_id);
CREATE INDEX IF NOT EXISTS idx_trade_ratings_deal ON trade_ratings(deal_id);
