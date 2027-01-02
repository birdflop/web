CREATE TABLE `repoPluginVersions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`pluginId` integer NOT NULL,
	`number` text NOT NULL,
	`channel` text NOT NULL,
	`gameVersions` text NOT NULL,
	`platforms` text NOT NULL,
	`changes` text NOT NULL,
	`requires` text NOT NULL,
	`optional` text NOT NULL,
	`fileName` text NOT NULL,
	`fileId` text NOT NULL,
	`size` integer NOT NULL,
	`sha512` text NOT NULL,
	`downloads` integer DEFAULT 0 NOT NULL,
	`createdAt` integer NOT NULL,
	FOREIGN KEY (`pluginId`) REFERENCES `repoPlugins`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `repoPluginVersions_fileId_unique` ON `repoPluginVersions` (`fileId`);--> statement-breakpoint
CREATE UNIQUE INDEX `repoPluginVersions_number_idx` ON `repoPluginVersions` (`pluginId`,`number`);--> statement-breakpoint
CREATE TABLE `repoPlugins` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`ownerId` text,
	`slug` text NOT NULL,
	`name` text NOT NULL,
	`summary` text NOT NULL,
	`body` text NOT NULL,
	`categories` text NOT NULL,
	`license` text NOT NULL,
	`links` text NOT NULL,
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL,
	FOREIGN KEY (`ownerId`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `repoPlugins_slug_unique` ON `repoPlugins` (`slug`);--> statement-breakpoint
CREATE INDEX `repoPlugins_owner_idx` ON `repoPlugins` (`ownerId`);