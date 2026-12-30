CREATE TABLE `serverInvites` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`serverId` integer NOT NULL,
	`tokenHash` text NOT NULL,
	`createdAt` integer NOT NULL,
	`expiresAt` integer NOT NULL,
	FOREIGN KEY (`serverId`) REFERENCES `servers`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `serverInvites_tokenHash_unique` ON `serverInvites` (`tokenHash`);--> statement-breakpoint
CREATE INDEX `serverInvites_server_idx` ON `serverInvites` (`serverId`);--> statement-breakpoint
CREATE TABLE `serverManagers` (
	`serverId` integer NOT NULL,
	`userId` text NOT NULL,
	`createdAt` integer NOT NULL,
	PRIMARY KEY(`serverId`, `userId`),
	FOREIGN KEY (`serverId`) REFERENCES `servers`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `serverManagers_user_idx` ON `serverManagers` (`userId`);--> statement-breakpoint
CREATE TABLE `serverSlugs` (
	`slug` text PRIMARY KEY NOT NULL,
	`serverId` integer NOT NULL,
	`createdAt` integer NOT NULL,
	FOREIGN KEY (`serverId`) REFERENCES `servers`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `serverSlugs_server_idx` ON `serverSlugs` (`serverId`);--> statement-breakpoint
ALTER TABLE `serverVotes` ADD `votifierRetryAt` integer;--> statement-breakpoint
ALTER TABLE `serverVotes` ADD `votifierAttempts` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `serverVotes` ADD `votifierFailure` text;--> statement-breakpoint
CREATE INDEX `serverVotes_retry_idx` ON `serverVotes` (`votifierRetryAt`) WHERE "votifierRetryAt" IS NOT NULL;--> statement-breakpoint
CREATE INDEX `serverVotes_ip_idx` ON `serverVotes` (`createdAt`) WHERE "ip" IS NOT NULL;