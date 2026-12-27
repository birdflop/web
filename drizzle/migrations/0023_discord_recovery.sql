CREATE TABLE `discordRecovery` (
	`userId` text PRIMARY KEY NOT NULL,
	`requestId` text NOT NULL,
	`originalDiscordId` text NOT NULL,
	`newDiscordId` text NOT NULL,
	`expires` integer NOT NULL,
	`approvedBy` text,
	FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `discordRecovery_requestId_unique` ON `discordRecovery` (`requestId`);