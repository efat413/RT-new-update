-- ==============================================================
-- Cloudflare D1 Migration 0033: Facebook Broadcast Sent Memory
-- Target Database: Configured via D1_DATABASE_NAME / D1_DATABASE_ID
--
-- Tracks which Facebook Messenger recipients (PSIDs) have already
-- been sent a broadcast so subsequent broadcasts target only new
-- recipients until the administrator explicitly resets memory.
-- ==============================================================

CREATE TABLE IF NOT EXISTS fb_broadcast_memory (
  psid TEXT PRIMARY KEY,
  recipient_id TEXT,
  recipient_name TEXT,
  page_id TEXT,
  campaign_id TEXT,
  sent_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_fb_broadcast_memory_sent_at ON fb_broadcast_memory(sent_at);
CREATE INDEX IF NOT EXISTS idx_fb_broadcast_memory_page_id ON fb_broadcast_memory(page_id);
