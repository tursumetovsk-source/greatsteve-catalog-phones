CREATE TABLE IF NOT EXISTS website_outbox (
  id TEXT PRIMARY KEY,
  payload TEXT NOT NULL,
  retry_at INTEGER NOT NULL DEFAULT 0,
  attempts INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS website_outbox_retry ON website_outbox (retry_at);
