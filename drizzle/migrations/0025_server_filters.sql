ALTER TABLE `servers` ADD `region` text;--> statement-breakpoint
ALTER TABLE `servers` ADD `languages` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `servers` ADD `cracked` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `servers` ADD `whitelisted` integer DEFAULT false NOT NULL;