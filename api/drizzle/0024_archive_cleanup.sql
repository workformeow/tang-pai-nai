-- #27 Archive cleanup (docs/features/category.md rules 2, 7, 11, 13). Categories are hidden
-- instead of archived: `is_archived` becomes `is_hidden`, and an archived category is a hidden
-- one. A wallet's `hidden_category_ids` (the categories it doesn't use) becomes
-- `unused_category_ids`, so "hidden" means one thing.
ALTER TABLE `categories` RENAME COLUMN `is_archived` TO `is_hidden`;
--> statement-breakpoint
ALTER TABLE `wallets` RENAME COLUMN `hidden_category_ids` TO `unused_category_ids`;
--> statement-breakpoint
-- A hidden category keeps its name (rule 2), but an archived one held none, so siblings may share
-- one. The first of each name keeps it (open before hidden, then the oldest); the others get
-- " (เดิม)", " (เดิม 2)", ... cut to fit 40 characters. Each renamed row takes the next changeSeq
-- so devices pull it.
CREATE TEMP TABLE `renamed_categories` AS
SELECT `id`, `suffix`, row_number() OVER (ORDER BY `id`) AS `n`
FROM (
  SELECT `id`, CASE `rn` WHEN 2 THEN ' (เดิม)' ELSE ' (เดิม ' || (`rn` - 1) || ')' END AS `suffix`
  FROM (
    SELECT `id`, row_number() OVER (
      PARTITION BY `book_id`, `type`, coalesce(`parent_id`, ''), lower(`name`)
      ORDER BY `is_hidden`, `created_at`, `id`
    ) AS `rn`
    FROM `categories`
    WHERE `deleted_at` IS NULL
  )
  WHERE `rn` > 1
);
--> statement-breakpoint
UPDATE `categories` SET
  `name` = substr(`categories`.`name`, 1, 40 - length(r.`suffix`)) || r.`suffix`,
  `updated_at` = strftime('%s', 'now') * 1000,
  `change_seq` = (SELECT `last_seq` FROM `sync_state` WHERE `id` = 1) + r.`n`
FROM `renamed_categories` AS r
WHERE `categories`.`id` = r.`id`;
--> statement-breakpoint
UPDATE `sync_state` SET `last_seq` = `last_seq` + (SELECT count(*) FROM `renamed_categories`)
WHERE `id` = 1;
--> statement-breakpoint
DROP TABLE `renamed_categories`;
--> statement-breakpoint
-- Archiving a parent archived its children with it; hiding one hides them through it (rule 7), so
-- a child hidden with its hidden parent clears its own flag: showing the parent brings it back.
CREATE TEMP TABLE `shown_children` AS
SELECT c.`id`, row_number() OVER (ORDER BY c.`id`) AS `n`
FROM `categories` AS c JOIN `categories` AS p ON p.`id` = c.`parent_id`
WHERE c.`is_hidden` = 1 AND p.`is_hidden` = 1 AND c.`deleted_at` IS NULL;
--> statement-breakpoint
UPDATE `categories` SET
  `is_hidden` = 0,
  `updated_at` = strftime('%s', 'now') * 1000,
  `change_seq` = (SELECT `last_seq` FROM `sync_state` WHERE `id` = 1) + s.`n`
FROM `shown_children` AS s
WHERE `categories`.`id` = s.`id`;
--> statement-breakpoint
UPDATE `sync_state` SET `last_seq` = `last_seq` + (SELECT count(*) FROM `shown_children`)
WHERE `id` = 1;
--> statement-breakpoint
DROP TABLE `shown_children`;
