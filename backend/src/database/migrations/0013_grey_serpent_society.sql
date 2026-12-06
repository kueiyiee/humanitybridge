CREATE TABLE `campaign_impact_reports` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`campaign_id` bigint unsigned NOT NULL,
	`coordinator_id` bigint unsigned NOT NULL,
	`actual_beneficiaries_reached` int NOT NULL,
	`funds_utilized` decimal(14,2) NOT NULL,
	`currency` varchar(3) NOT NULL,
	`activities_completed` text NOT NULL,
	`outcomes_achieved` text NOT NULL,
	`evidence_media_id` bigint unsigned,
	`status` varchar(32) NOT NULL DEFAULT 'PENDING_REVIEW',
	`verification_notes` text,
	`verified_by` bigint unsigned,
	`submitted_at` timestamp(3) NOT NULL DEFAULT (now()),
	`verified_at` timestamp(3),
	CONSTRAINT `campaign_impact_reports_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `media_files` MODIFY COLUMN `storage_scope` varchar(32) NOT NULL;--> statement-breakpoint
ALTER TABLE `campaigns` ADD `category` varchar(80) DEFAULT 'Other' NOT NULL;--> statement-breakpoint
ALTER TABLE `campaigns` ADD `objectives` text;--> statement-breakpoint
ALTER TABLE `campaigns` ADD `cover_media_id` bigint unsigned;--> statement-breakpoint
ALTER TABLE `campaigns` ADD `cover_alt_text` varchar(255);--> statement-breakpoint
ALTER TABLE `campaigns` ADD `gallery_json` text;--> statement-breakpoint
ALTER TABLE `campaigns` ADD `beneficiary_target` int;--> statement-breakpoint
ALTER TABLE `campaigns` ADD `expected_impact` text;--> statement-breakpoint
ALTER TABLE `campaigns` ADD `location` varchar(180);--> statement-breakpoint
ALTER TABLE `campaigns` ADD `publication_at` timestamp(3);--> statement-breakpoint
ALTER TABLE `campaigns` ADD `publication_requested_by` bigint unsigned;--> statement-breakpoint
ALTER TABLE `campaigns` ADD `timezone` varchar(64) DEFAULT 'Africa/Juba' NOT NULL;--> statement-breakpoint
ALTER TABLE `campaigns` ADD `reviewer_id` bigint unsigned;--> statement-breakpoint
ALTER TABLE `campaigns` ADD `internal_notes` text;--> statement-breakpoint
ALTER TABLE `campaign_impact_reports` ADD CONSTRAINT `campaign_impact_reports_campaign_id_campaigns_id_fk` FOREIGN KEY (`campaign_id`) REFERENCES `campaigns`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `campaign_impact_reports` ADD CONSTRAINT `campaign_impact_reports_coordinator_id_users_id_fk` FOREIGN KEY (`coordinator_id`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `campaign_impact_reports` ADD CONSTRAINT `campaign_impact_reports_evidence_media_id_media_files_id_fk` FOREIGN KEY (`evidence_media_id`) REFERENCES `media_files`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `campaign_impact_reports` ADD CONSTRAINT `campaign_impact_reports_verified_by_users_id_fk` FOREIGN KEY (`verified_by`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `ix_campaign_impact_reports_campaign` ON `campaign_impact_reports` (`campaign_id`);--> statement-breakpoint
CREATE INDEX `ix_campaign_impact_reports_status` ON `campaign_impact_reports` (`status`);--> statement-breakpoint
ALTER TABLE `campaigns` ADD CONSTRAINT `campaigns_cover_media_id_media_files_id_fk` FOREIGN KEY (`cover_media_id`) REFERENCES `media_files`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `campaigns` ADD CONSTRAINT `campaigns_publication_requested_by_users_id_fk` FOREIGN KEY (`publication_requested_by`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `campaigns` ADD CONSTRAINT `campaigns_reviewer_id_users_id_fk` FOREIGN KEY (`reviewer_id`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;