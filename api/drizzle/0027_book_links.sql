CREATE TABLE `book_links` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`book_id` text NOT NULL,
	`token_hash` text NOT NULL,
	`wallet_ids` text NOT NULL,
	`show_transactions` integer NOT NULL,
	`show_notes` integer NOT NULL,
	`created_at` integer NOT NULL,
	`expires_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`book_id`) REFERENCES `books`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `book_links_tokenHash_unique` ON `book_links` (`token_hash`);--> statement-breakpoint
CREATE INDEX `book_links_user_idx` ON `book_links` (`user_id`);--> statement-breakpoint
CREATE INDEX `book_links_book_idx` ON `book_links` (`book_id`);--> statement-breakpoint
CREATE INDEX `book_links_expires_idx` ON `book_links` (`expires_at`);