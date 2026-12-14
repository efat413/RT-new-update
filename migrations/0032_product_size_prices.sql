-- ==============================================================
-- Migration 0032: Per-Size Product Pricing (size_prices_json)
-- Target Database: Configured via D1_DATABASE_NAME / D1_DATABASE_ID
-- ==============================================================

ALTER TABLE products ADD COLUMN size_prices_json TEXT;
