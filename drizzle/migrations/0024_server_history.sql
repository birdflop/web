CREATE TABLE `serverStatusHourly` (
	`serverId` integer NOT NULL,
	`hour` integer NOT NULL,
	`checks` integer NOT NULL,
	`onlineChecks` integer NOT NULL,
	`playersSum` integer NOT NULL,
	`playersPeak` integer NOT NULL,
	PRIMARY KEY(`serverId`, `hour`),
	FOREIGN KEY (`serverId`) REFERENCES `servers`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `serverStatusHourly_hour_idx` ON `serverStatusHourly` (`hour`);