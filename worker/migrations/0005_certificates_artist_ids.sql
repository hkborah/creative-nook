ALTER TABLE `sellers` ADD `artist_public_id` text;
--> statement-breakpoint
UPDATE `sellers`
SET `artist_public_id` = 'CN-ART-' || upper(hex(randomblob(5)))
WHERE `artist_public_id` IS NULL;
--> statement-breakpoint
CREATE UNIQUE INDEX `sellers_artist_public_id_unique` ON `sellers` (`artist_public_id`);
--> statement-breakpoint
CREATE TABLE `certificates` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`artwork_id` integer NOT NULL,
	`certificate_ref` text NOT NULL,
	`artist_ref` text,
	`order_id` integer,
	`issued_at` text NOT NULL,
	`snapshot_json` text NOT NULL,
	`created_by` text NOT NULL,
	CONSTRAINT `certificates_artwork_id_unique` UNIQUE(`artwork_id`),
	CONSTRAINT `certificates_certificate_ref_unique` UNIQUE(`certificate_ref`),
	FOREIGN KEY (`artwork_id`) REFERENCES `artworks`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `certificates_artwork_idx` ON `certificates` (`artwork_id`);
