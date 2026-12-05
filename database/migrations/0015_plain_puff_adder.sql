CREATE TABLE `community_comments` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`resource_type` varchar(16) NOT NULL,
	`story_id` bigint unsigned,
	`case_id` bigint unsigned,
	`campaign_id` bigint unsigned,
	`author_name` varchar(120) NOT NULL,
	`author_email` varchar(255) NOT NULL,
	`is_anonymous` boolean NOT NULL DEFAULT false,
	`comment_body` text NOT NULL,
	`status` varchar(24) NOT NULL DEFAULT 'PENDING',
	`submission_key` varchar(128),
	`moderation_notes` text,
	`moderated_by` bigint unsigned,
	`moderated_at` timestamp(3),
	`created_at` timestamp(3) NOT NULL DEFAULT (now()),
	`updated_at` timestamp(3) NOT NULL DEFAULT (now()),
	CONSTRAINT `community_comments_id` PRIMARY KEY(`id`),
	CONSTRAINT `ux_community_comments_submission_key` UNIQUE(`submission_key`)
);
--> statement-breakpoint
CREATE TABLE `support_contributions` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`reference_code` varchar(40) NOT NULL,
	`target_type` varchar(16) NOT NULL DEFAULT 'GENERAL',
	`story_id` bigint unsigned,
	`case_id` bigint unsigned,
	`campaign_id` bigint unsigned,
	`contribution_type` varchar(24) NOT NULL,
	`item_type` varchar(40),
	`donor_name` varchar(120) NOT NULL,
	`donor_email` varchar(255) NOT NULL,
	`donor_phone` varchar(48),
	`is_anonymous` boolean NOT NULL DEFAULT false,
	`message` text,
	`amount` decimal(14,2),
	`currency` varchar(3),
	`payment_method` varchar(40),
	`payment_provider` varchar(120),
	`payment_reference` varchar(120),
	`payment_date` timestamp(3),
	`evidence_filename` varchar(255),
	`evidence_mime_type` varchar(120),
	`evidence_size_bytes` int,
	`item_description` text,
	`quantity` varchar(80),
	`estimated_value` decimal(14,2),
	`estimated_value_currency` varchar(3),
	`delivery_method` varchar(160),
	`expected_delivery_date` timestamp(3),
	`status` varchar(32) NOT NULL DEFAULT 'SUBMITTED',
	`donation_reference` varchar(64),
	`submission_key` varchar(128),
	`reviewed_by` bigint unsigned,
	`review_notes` text,
	`reviewed_at` timestamp(3),
	`received_at` timestamp(3),
	`created_at` timestamp(3) NOT NULL DEFAULT (now()),
	`updated_at` timestamp(3) NOT NULL DEFAULT (now()),
	CONSTRAINT `support_contributions_id` PRIMARY KEY(`id`),
	CONSTRAINT `ux_support_contributions_reference` UNIQUE(`reference_code`),
	CONSTRAINT `ux_support_contributions_submission_key` UNIQUE(`submission_key`),
	CONSTRAINT `ux_support_contributions_donation_reference` UNIQUE(`donation_reference`),
	CONSTRAINT `ux_support_contributions_payment_reference` UNIQUE(`payment_provider`,`payment_reference`)
);
--> statement-breakpoint
ALTER TABLE `community_comments` ADD CONSTRAINT `community_comments_story_id_stories_id_fk` FOREIGN KEY (`story_id`) REFERENCES `stories`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `community_comments` ADD CONSTRAINT `community_comments_case_id_humanitarian_cases_id_fk` FOREIGN KEY (`case_id`) REFERENCES `humanitarian_cases`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `community_comments` ADD CONSTRAINT `community_comments_campaign_id_campaigns_id_fk` FOREIGN KEY (`campaign_id`) REFERENCES `campaigns`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `community_comments` ADD CONSTRAINT `community_comments_moderated_by_users_id_fk` FOREIGN KEY (`moderated_by`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `support_contributions` ADD CONSTRAINT `support_contributions_story_id_stories_id_fk` FOREIGN KEY (`story_id`) REFERENCES `stories`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `support_contributions` ADD CONSTRAINT `support_contributions_case_id_humanitarian_cases_id_fk` FOREIGN KEY (`case_id`) REFERENCES `humanitarian_cases`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `support_contributions` ADD CONSTRAINT `support_contributions_campaign_id_campaigns_id_fk` FOREIGN KEY (`campaign_id`) REFERENCES `campaigns`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `support_contributions` ADD CONSTRAINT `support_contributions_reviewed_by_users_id_fk` FOREIGN KEY (`reviewed_by`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `ix_community_comments_status` ON `community_comments` (`status`);--> statement-breakpoint
CREATE INDEX `ix_community_comments_story` ON `community_comments` (`story_id`);--> statement-breakpoint
CREATE INDEX `ix_community_comments_case` ON `community_comments` (`case_id`);--> statement-breakpoint
CREATE INDEX `ix_community_comments_campaign` ON `community_comments` (`campaign_id`);--> statement-breakpoint
CREATE INDEX `ix_support_contributions_status` ON `support_contributions` (`status`);--> statement-breakpoint
CREATE INDEX `ix_support_contributions_campaign` ON `support_contributions` (`campaign_id`);--> statement-breakpoint
CREATE INDEX `ix_support_contributions_case` ON `support_contributions` (`case_id`);--> statement-breakpoint
CREATE INDEX `ix_support_contributions_story` ON `support_contributions` (`story_id`);--> statement-breakpoint
