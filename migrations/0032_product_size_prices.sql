-- Migration 0032: Per-Size Product Pricing
-- Stores size-specific selling price overrides keyed by size option in size_prices_json

ALTER TABLE products ADD COLUMN size_prices_json TEXT DEFAULT '{}';
