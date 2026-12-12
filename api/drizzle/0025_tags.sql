-- #28 Tags (docs/features/tag.md): a book's tags, and the tag ids a transaction or a recurring
-- rule carries (a JSON array, no FK: the server drops gone ids on push).
CREATE TABLE `tags` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`book_id` text NOT NULL,
	`name` text NOT NULL,
	`color` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`change_seq` integer NOT NULL,
	`updated_by` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`book_id`) REFERENCES `books`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `tags_user_seq_idx` ON `tags` (`user_id`,`change_seq`);--> statement-breakpoint
CREATE INDEX `tags_change_seq_idx` ON `tags` (`change_seq`);--> statement-breakpoint
CREATE INDEX `tags_book_idx` ON `tags` (`book_id`);--> statement-breakpoint
ALTER TABLE `transactions` ADD `tag_ids` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `recurring_rules` ADD `tag_ids` text DEFAULT '[]' NOT NULL;