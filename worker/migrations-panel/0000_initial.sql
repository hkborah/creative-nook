-- Secondary Exchange panel / partners directory — own D1 database (binding
-- SECONDARY_PANEL_DB). Valuers are panel members; valuationPanelists links
-- valuation ids from SECONDARY_DB to named panel members without a cross-DB FK.

CREATE TABLE `panel_members` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`role` text NOT NULL,
	`specialisation` text,
	`bio` text,
	`email` text,
	`phone` text,
	`city` text,
	`status` text DEFAULT 'active' NOT NULL,
	`joined_at` text,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	`updated_at` text
);
--> statement-breakpoint
CREATE TABLE `panel_applications` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`role` text,
	`experience` text,
	`portfolio_url` text,
	`status` text DEFAULT 'pending' NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `insurers` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`contact_email` text,
	`contact_phone` text,
	`address` text,
	`policy_prefix` text,
	`status` text DEFAULT 'active' NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	`updated_at` text
);
--> statement-breakpoint
CREATE TABLE `valuation_panelists` (
	`valuation_id` integer NOT NULL,
	`panel_member_id` integer NOT NULL REFERENCES `panel_members`(`id`),
	`role_in_valuation` text,
	`signed_at` text,
	PRIMARY KEY(`valuation_id`, `panel_member_id`)
);
