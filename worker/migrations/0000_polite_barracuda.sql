CREATE TABLE `artworks` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`sku` text NOT NULL,
	`seller_id` text NOT NULL,
	`title` text NOT NULL,
	`description` text,
	`medium_tier` text NOT NULL,
	`medium_subvariant` text,
	`substrate` text NOT NULL,
	`panel_format` text NOT NULL,
	`framing_state` text NOT NULL,
	`movement_tag` text NOT NULL,
	`width_in` integer NOT NULL,
	`height_in` integer NOT NULL,
	`scale_band` text NOT NULL,
	`valuation_band` text,
	`color_palette` text,
	`orientation` text,
	`weight_kg` integer DEFAULT 5 NOT NULL,
	`dispatch_lead_days` integer DEFAULT 7,
	`price_expected` integer NOT NULL,
	`commission_bps` integer NOT NULL,
	`round_enabled` integer DEFAULT true NOT NULL,
	`pre_gst_price` integer NOT NULL,
	`gst_rate_bps` integer NOT NULL,
	`gst_amount` integer NOT NULL,
	`customer_total` integer NOT NULL,
	`availability` text DEFAULT 'drop_01' NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`image_url` text,
	`verso_scan_url` text,
	`creation_year` text,
	`completion_date` text,
	`touch_dry_locked_until` text,
	`edition_details` text,
	`signature_location` text,
	`storage_advice` text,
	`hsn_code` text DEFAULT '9701',
	`rating` integer DEFAULT 0,
	`rating_count` integer DEFAULT 0,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	`updated_at` text,
	FOREIGN KEY (`seller_id`) REFERENCES `users`(`clerk_id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `artworks_seller_idx` ON `artworks` (`seller_id`);--> statement-breakpoint
CREATE INDEX `artworks_status_idx` ON `artworks` (`status`);--> statement-breakpoint
CREATE INDEX `artworks_medium_idx` ON `artworks` (`medium_tier`);--> statement-breakpoint
CREATE INDEX `artworks_availability_idx` ON `artworks` (`availability`);--> statement-breakpoint
CREATE TABLE `custom_requests` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`request_id` text NOT NULL,
	`user_id` text NOT NULL,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`phone` text NOT NULL,
	`category` text DEFAULT 'Any' NOT NULL,
	`budget` text DEFAULT 'Flexible' NOT NULL,
	`description` text NOT NULL,
	`image` text,
	`submitted_at` text DEFAULT (datetime('now')) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `custom_requests_request_id_unique` ON `custom_requests` (`request_id`);--> statement-breakpoint
CREATE TABLE `invoices` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`invoice_no` text NOT NULL,
	`order_id` integer NOT NULL,
	`seller_id` text NOT NULL,
	`seller_of_record` text DEFAULT 'seller' NOT NULL,
	`seller_gstin` text,
	`buyer_name` text,
	`buyer_gstin` text,
	`place_of_supply` text,
	`line_items` text NOT NULL,
	`taxable_value` integer NOT NULL,
	`gst_amount` integer NOT NULL,
	`total` integer NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`seller_id`) REFERENCES `users`(`clerk_id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `invoices_invoice_no_unique` ON `invoices` (`invoice_no`);--> statement-breakpoint
CREATE TABLE `orders` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`order_no` text NOT NULL,
	`artwork_id` integer NOT NULL,
	`buyer_id` text NOT NULL,
	`seller_id` text NOT NULL,
	`quantity` integer DEFAULT 1 NOT NULL,
	`artwork_title` text,
	`artwork_image` text,
	`artwork_medium_tier` text,
	`artwork_dimensions` text,
	`price_expected` integer NOT NULL,
	`pre_gst_price` integer NOT NULL,
	`gst_rate_bps` integer NOT NULL,
	`gst_amount` integer NOT NULL,
	`customer_total` integer NOT NULL,
	`gateway_fee` integer DEFAULT 0 NOT NULL,
	`shipping_cost` integer DEFAULT 0 NOT NULL,
	`razorpay_order_id` text,
	`razorpay_payment_id` text,
	`payment_status` text DEFAULT 'pending' NOT NULL,
	`shiprocket_order_id` text,
	`shiprocket_shipment_id` text,
	`awb` text,
	`courier` text,
	`tracking_number` text,
	`shipping_name` text,
	`shipping_phone` text,
	`shipping_address` text,
	`shipping_city` text,
	`shipping_state` text,
	`shipping_pincode` text,
	`status` text DEFAULT 'ordered' NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	`delivered_at` text,
	FOREIGN KEY (`artwork_id`) REFERENCES `artworks`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`buyer_id`) REFERENCES `users`(`clerk_id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`seller_id`) REFERENCES `users`(`clerk_id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `orders_order_no_unique` ON `orders` (`order_no`);--> statement-breakpoint
CREATE INDEX `orders_buyer_idx` ON `orders` (`buyer_id`);--> statement-breakpoint
CREATE INDEX `orders_seller_idx` ON `orders` (`seller_id`);--> statement-breakpoint
CREATE INDEX `orders_razorpay_order_idx` ON `orders` (`razorpay_order_id`);--> statement-breakpoint
CREATE TABLE `payouts` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`order_id` integer NOT NULL,
	`seller_id` text NOT NULL,
	`gross_sale` integer NOT NULL,
	`cn_commission` integer NOT NULL,
	`gateway_fee` integer DEFAULT 0 NOT NULL,
	`shipping_cost` integer DEFAULT 0 NOT NULL,
	`tds_amount` integer DEFAULT 0 NOT NULL,
	`tcs_amount` integer DEFAULT 0 NOT NULL,
	`net_payout` integer NOT NULL,
	`status` text DEFAULT 'held' NOT NULL,
	`razorpay_transfer_id` text,
	`released_at` text,
	`paid_at` text,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`seller_id`) REFERENCES `users`(`clerk_id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `payouts_seller_idx` ON `payouts` (`seller_id`);--> statement-breakpoint
CREATE INDEX `payouts_status_idx` ON `payouts` (`status`);--> statement-breakpoint
CREATE TABLE `reviews` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`artwork_id` integer NOT NULL,
	`reviewer_id` text,
	`reviewer_name` text NOT NULL,
	`stars` integer NOT NULL,
	`comment` text,
	`status` text DEFAULT 'pending' NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`artwork_id`) REFERENCES `artworks`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `reviews_artwork_idx` ON `reviews` (`artwork_id`);--> statement-breakpoint
CREATE TABLE `sellers` (
	`user_id` text PRIMARY KEY NOT NULL,
	`store_name` text NOT NULL,
	`bio` text,
	`pickup_address` text,
	`pickup_city` text,
	`pickup_state` text,
	`pickup_pincode` text,
	`pickup_contact_person` text,
	`pickup_contact_phone` text,
	`billing_same_as_dispatch` integer DEFAULT true,
	`billing_address` text,
	`billing_city` text,
	`billing_state` text,
	`billing_pincode` text,
	`has_gst` integer DEFAULT true NOT NULL,
	`gst_number` text,
	`legal_business_name` text,
	`pan_number` text,
	`pan_verified` integer DEFAULT false,
	`kyc_status` text DEFAULT 'pending' NOT NULL,
	`account_name` text,
	`account_number` text,
	`ifsc` text,
	`bank_name` text,
	`seller_agreement_accepted` integer DEFAULT false,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	`updated_at` text,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`clerk_id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `settings` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `users` (
	`clerk_id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`name` text,
	`role` text DEFAULT 'buyer' NOT NULL,
	`shipping_name` text,
	`shipping_phone` text,
	`shipping_address` text,
	`shipping_city` text,
	`shipping_state` text,
	`shipping_pincode` text,
	`shipping_landmark` text,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	`updated_at` text
);
--> statement-breakpoint
CREATE INDEX `users_email_idx` ON `users` (`email`);