-- Seller contracted payout (exact amount agreed before listing) and auction close mode:
-- close_mode = 'fixed' closes at closes_at; 'rolling' closes close_after_days after the latest bid.
ALTER TABLE `lots` ADD COLUMN `seller_contracted_paise` integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE `lots` ADD COLUMN `close_mode` text DEFAULT 'fixed' NOT NULL;
--> statement-breakpoint
ALTER TABLE `lots` ADD COLUMN `close_after_days` integer;
--> statement-breakpoint
-- Backfill existing lots with the demo default (90% of the opening minimum).
UPDATE `lots` SET `seller_contracted_paise` = CAST(`base_price_paise` * 0.9 AS INTEGER) WHERE `seller_contracted_paise` = 0;
