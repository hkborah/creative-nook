ALTER TABLE `artworks` ADD `deleted_at` text;
--> statement-breakpoint
CREATE TABLE `sequences` (
	`name` text PRIMARY KEY NOT NULL,
	`value` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
INSERT OR IGNORE INTO `sequences` (`name`, `value`)
SELECT 'invoice-' || substr(invoice_no, 8, 4), MAX(CAST(substr(invoice_no, 13) AS INTEGER))
FROM invoices
GROUP BY substr(invoice_no, 8, 4);
