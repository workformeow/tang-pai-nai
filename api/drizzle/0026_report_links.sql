CREATE TABLE `report_links` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`token_hash` text NOT NULL,
	`content` text NOT NULL,
	`created_at` integer NOT NULL,
	`expires_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `report_links_tokenHash_unique` ON `report_links` (`token_hash`);--> statement-breakpoint
CREATE INDEX `report_links_user_idx` ON `report_links` (`user_id`);--> statement-breakpoint
CREATE INDEX `report_links_expires_idx` ON `report_links` (`expires_at`);