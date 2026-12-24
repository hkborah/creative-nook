-- Secondary Exchange — own D1 database (binding SECONDARY_DB).
-- Money in integer paise; timestamps SQLite datetime text; shared customers are
-- linked by Clerk user id without cross-database foreign keys.

CREATE TABLE `consignors` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`clerk_user_id` text NOT NULL,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`phone` text,
	`address` text,
	`city` text,
	`state` text,
	`pincode` text,
	`kyc_status` text DEFAULT 'pending' NOT NULL,
	`payout_account_name` text,
	`payout_account_number` text,
	`payout_ifsc` text,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	`updated_at` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `consignors_clerk_user_id_unique` ON `consignors` (`clerk_user_id`);
--> statement-breakpoint
CREATE TABLE `submissions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`consignor_id` integer REFERENCES `consignors`(`id`),
	`artist_name` text NOT NULL,
	`title` text NOT NULL,
	`year` text,
	`medium` text,
	`dimensions_text` text,
	`description` text,
	`provenance_summary` text,
	`images_json` text,
	`status` text DEFAULT 'submitted' NOT NULL,
	`intake_notes` text,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	`updated_at` text
);
--> statement-breakpoint
CREATE INDEX `sec_submissions_consignor_idx` ON `submissions` (`consignor_id`);
--> statement-breakpoint
CREATE TABLE `artworks` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`consignor_id` integer REFERENCES `consignors`(`id`),
	`artist_name` text NOT NULL,
	`title` text NOT NULL,
	`year` text,
	`medium` text NOT NULL,
	`height_in` real,
	`width_in` real,
	`depth_in` real,
	`dimensions_text` text,
	`category` text,
	`edition_uniqueness` text,
	`description` text,
	`provenance_summary` text,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	`updated_at` text
);
--> statement-breakpoint
CREATE INDEX `sec_artworks_consignor_idx` ON `artworks` (`consignor_id`);
--> statement-breakpoint
CREATE TABLE `lot_images` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`artwork_id` integer NOT NULL REFERENCES `artworks`(`id`),
	`r2_key` text,
	`url` text,
	`kind` text DEFAULT 'obverse' NOT NULL,
	`caption` text,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `sec_lot_images_artwork_idx` ON `lot_images` (`artwork_id`);
--> statement-breakpoint
CREATE TABLE `lots` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`lot_no` text NOT NULL,
	`artwork_id` integer NOT NULL REFERENCES `artworks`(`id`),
	`consignor_id` integer REFERENCES `consignors`(`id`),
	`base_price_paise` integer NOT NULL,
	`estimate_low_paise` integer,
	`estimate_high_paise` integer,
	`bid_increment_paise` integer DEFAULT 10000 NOT NULL,
	`buyer_premium_bps` integer DEFAULT 1250 NOT NULL,
	`seller_commission_bps` integer DEFAULT 1000 NOT NULL,
	`opens_at` text,
	`closes_at` text,
	`status` text DEFAULT 'draft' NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	`updated_at` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `lots_lot_no_unique` ON `lots` (`lot_no`);
--> statement-breakpoint
CREATE INDEX `sec_lots_artwork_idx` ON `lots` (`artwork_id`);
--> statement-breakpoint
CREATE INDEX `sec_lots_status_idx` ON `lots` (`status`);
--> statement-breakpoint
CREATE TABLE `bids` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`lot_id` integer NOT NULL REFERENCES `lots`(`id`),
	`bidder_clerk_user_id` text NOT NULL,
	`bidder_name` text,
	`amount_paise` integer NOT NULL,
	`placed_at` text DEFAULT (datetime('now')) NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `sec_bids_lot_idx` ON `bids` (`lot_id`);
--> statement-breakpoint
CREATE INDEX `sec_bids_bidder_idx` ON `bids` (`bidder_clerk_user_id`);
--> statement-breakpoint
CREATE TABLE `condition_reports` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`artwork_id` integer NOT NULL REFERENCES `artworks`(`id`),
	`lot_id` integer REFERENCES `lots`(`id`),
	`prepared_by` text,
	`examined_at` text,
	`overall_grade` text,
	`notes` text,
	`defects` text,
	`restoration_history` text,
	`dimensions_verified` integer DEFAULT 0 NOT NULL,
	`signature_verified` integer DEFAULT 0 NOT NULL,
	`report_file_key` text,
	`status` text DEFAULT 'draft' NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	`updated_at` text
);
--> statement-breakpoint
CREATE INDEX `sec_condition_reports_artwork_idx` ON `condition_reports` (`artwork_id`);
--> statement-breakpoint
CREATE TABLE `valuations` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`artwork_id` integer NOT NULL REFERENCES `artworks`(`id`),
	`lot_id` integer REFERENCES `lots`(`id`),
	`base_price_paise` integer NOT NULL,
	`estimate_low_paise` integer,
	`estimate_high_paise` integer,
	`reasoning` text,
	`valuation_date` text,
	`status` text DEFAULT 'draft' NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	`updated_at` text
);
--> statement-breakpoint
CREATE INDEX `sec_valuations_artwork_idx` ON `valuations` (`artwork_id`);
--> statement-breakpoint
CREATE TABLE `provenance_records` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`artwork_id` integer NOT NULL REFERENCES `artworks`(`id`),
	`sequence_no` integer DEFAULT 0 NOT NULL,
	`period_from` text,
	`period_to` text,
	`owner_name` text,
	`acquisition_method` text,
	`location` text,
	`source_document` text,
	`is_gap` integer DEFAULT 0 NOT NULL,
	`notes` text,
	`created_at` text DEFAULT (datetime('now')) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `sec_provenance_artwork_idx` ON `provenance_records` (`artwork_id`);
--> statement-breakpoint
CREATE TABLE `insurance_policies` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`insurer_id` integer,
	`artwork_id` integer REFERENCES `artworks`(`id`),
	`lot_id` integer REFERENCES `lots`(`id`),
	`order_id` integer,
	`coverage_type` text DEFAULT 'transit' NOT NULL,
	`policy_number` text,
	`coverage_amount_paise` integer,
	`premium_paise` integer,
	`valid_from` text,
	`valid_to` text,
	`status` text DEFAULT 'active' NOT NULL,
	`document_key` text,
	`created_at` text DEFAULT (datetime('now')) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `sec_insurance_lot_idx` ON `insurance_policies` (`lot_id`);
--> statement-breakpoint
CREATE TABLE `orders` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`lot_id` integer NOT NULL REFERENCES `lots`(`id`),
	`buyer_clerk_user_id` text NOT NULL,
	`final_price_paise` integer NOT NULL,
	`buyer_premium_bps` integer DEFAULT 1250 NOT NULL,
	`buyer_premium_paise` integer DEFAULT 0 NOT NULL,
	`gst_paise` integer DEFAULT 0 NOT NULL,
	`total_paise` integer DEFAULT 0 NOT NULL,
	`seller_commission_bps` integer DEFAULT 1000 NOT NULL,
	`seller_commission_paise` integer DEFAULT 0 NOT NULL,
	`net_to_consignor_paise` integer DEFAULT 0 NOT NULL,
	`escrow_status` text DEFAULT 'pending' NOT NULL,
	`payment_status` text DEFAULT 'pending' NOT NULL,
	`payment_ref` text,
	`delivery_quote_paise` integer,
	`delivery_insured` integer DEFAULT 0 NOT NULL,
	`shipping_name` text,
	`shipping_phone` text,
	`shipping_address` text,
	`shipping_city` text,
	`shipping_state` text,
	`shipping_pincode` text,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	`settled_at` text
);
--> statement-breakpoint
CREATE INDEX `sec_orders_buyer_idx` ON `orders` (`buyer_clerk_user_id`);
--> statement-breakpoint
CREATE INDEX `sec_orders_lot_idx` ON `orders` (`lot_id`);
--> statement-breakpoint
CREATE TABLE `shipments` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`order_id` integer NOT NULL REFERENCES `orders`(`id`),
	`carrier` text,
	`awb` text,
	`tracking_status` text,
	`insurance_policy_id` integer,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	`updated_at` text
);
--> statement-breakpoint
CREATE INDEX `sec_shipments_order_idx` ON `shipments` (`order_id`);
--> statement-breakpoint
CREATE TABLE `ledger_events` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`artwork_id` integer REFERENCES `artworks`(`id`),
	`lot_id` integer REFERENCES `lots`(`id`),
	`event_type` text NOT NULL,
	`event_at` text DEFAULT (datetime('now')) NOT NULL,
	`title` text,
	`description` text,
	`actor_type` text,
	`actor_id` text,
	`actor_name` text,
	`reference_type` text,
	`reference_id` text,
	`is_public` integer DEFAULT 1 NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `sec_ledger_artwork_idx` ON `ledger_events` (`artwork_id`);
--> statement-breakpoint
CREATE INDEX `sec_ledger_lot_idx` ON `ledger_events` (`lot_id`);
--> statement-breakpoint
CREATE TABLE `secondary_settings` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL
);
