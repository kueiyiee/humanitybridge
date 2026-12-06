ALTER TABLE `story_consents` ADD `consent_evidence_media_id` bigint unsigned;--> statement-breakpoint
ALTER TABLE `story_consents` ADD `identity_text_reviewed` boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `story_consents` ADD `identity_media_reviewed` boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `story_consents` ADD `identity_details_reviewed` boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `story_consents` ADD `identity_protection_reviewed_by` bigint unsigned;--> statement-breakpoint
ALTER TABLE `story_consents` ADD `identity_protection_reviewed_at` timestamp(3);--> statement-breakpoint
ALTER TABLE `story_consents` ADD CONSTRAINT `story_consents_identity_protection_reviewed_by_users_id_fk` FOREIGN KEY (`identity_protection_reviewed_by`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;