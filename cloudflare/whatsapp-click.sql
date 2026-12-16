CREATE TABLE IF NOT EXISTS whatsapp_click_limits (
  address_key TEXT NOT NULL,
  at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS whatsapp_click_limits_address_at ON whatsapp_click_limits (address_key, at);
CREATE INDEX IF NOT EXISTS whatsapp_click_limits_at ON whatsapp_click_limits (at);
