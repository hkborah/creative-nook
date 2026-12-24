-- One escrow order per lot (guards idempotent checkout under concurrent requests).
CREATE UNIQUE INDEX IF NOT EXISTS `sec_orders_lot_unique` ON `orders` (`lot_id`);
--> statement-breakpoint
DROP INDEX IF EXISTS `sec_orders_lot_idx`;
