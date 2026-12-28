ALTER TABLE trade_deals ADD COLUMN pickup_code_attempts INTEGER NOT NULL DEFAULT 0;
ALTER TABLE trade_deals ADD COLUMN delivery_code_attempts INTEGER NOT NULL DEFAULT 0;
