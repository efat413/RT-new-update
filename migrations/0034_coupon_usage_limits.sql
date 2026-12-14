-- Migration: 0034_coupon_usage_limits.sql
-- Adds optional usage limits (e.g. first 10 or 20 customers), live redemption counter,
-- and optional 1-use-per-customer (phone) enforcement to promo coupons.

ALTER TABLE coupons ADD COLUMN max_uses INTEGER DEFAULT NULL;
ALTER TABLE coupons ADD COLUMN used_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE coupons ADD COLUMN one_per_customer INTEGER NOT NULL DEFAULT 0;
