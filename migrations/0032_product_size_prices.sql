-- ==============================================================
-- Migration 0032: Per-Size Product Pricing (size_prices_json)
-- Target Database: rondhonutrade (ID: 3276795d-5593-42c0-8e14-947f3ab1172b)
-- ==============================================================

ALTER TABLE products ADD COLUMN size_prices_json TEXT;
