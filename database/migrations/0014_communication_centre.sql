ALTER TABLE `volunteer_applications`
	ADD `reference_code` varchar(40),
	ADD `country` varchar(120),
	ADD `areas_of_interest` text,
	ADD `experience` text,
	ADD `consent` boolean DEFAULT false,
	ADD `priority` varchar(24) DEFAULT 'NORMAL' NOT NULL,
	ADD `assigned_admin_id` bigint unsigned,
	ADD `submission_key` varchar(128),
	ADD `received_at` timestamp(3),
	ADD `read_at` timestamp(3),
	ADD `assigned_at` timestamp(3),
	ADD `reviewed_at` timestamp(3),
	ADD `responded_at` timestamp(3),
	ADD `resolved_at` timestamp(3),
	ADD `closed_at` timestamp(3),
	ADD `archived_at` timestamp(3),
	ADD `last_updated_at` timestamp(3);--> statement-breakpoint
ALTER TABLE `volunteer_applications`
	ADD CONSTRAINT `volunteer_applications_assigned_admin_id_users_id_fk`
	FOREIGN KEY (`assigned_admin_id`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint

ALTER TABLE `partnership_enquiries`
	ADD `reference_code` varchar(40),
	ADD `phone` varchar(48),
	ADD `country` varchar(120),
	ADD `partnership_category` varchar(120),
	ADD `expected_contribution` text,
	ADD `priority` varchar(24) DEFAULT 'NORMAL' NOT NULL,
	ADD `assigned_admin_id` bigint unsigned,
	ADD `submission_key` varchar(128),
	ADD `received_at` timestamp(3),
	ADD `read_at` timestamp(3),
	ADD `assigned_at` timestamp(3),
	ADD `reviewed_at` timestamp(3),
	ADD `responded_at` timestamp(3),
	ADD `resolved_at` timestamp(3),
	ADD `closed_at` timestamp(3),
	ADD `archived_at` timestamp(3),
	ADD `last_updated_at` timestamp(3);--> statement-breakpoint
ALTER TABLE `partnership_enquiries`
	ADD CONSTRAINT `partnership_enquiries_assigned_admin_id_users_id_fk`
	FOREIGN KEY (`assigned_admin_id`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint

ALTER TABLE `contact_messages`
	ADD `reference_code` varchar(40),
	ADD `phone` varchar(48),
	ADD `category` varchar(48) DEFAULT 'GENERAL_CONTACT' NOT NULL,
	ADD `priority` varchar(24) DEFAULT 'NORMAL' NOT NULL,
	ADD `assigned_admin_id` bigint unsigned,
	ADD `submission_key` varchar(128),
	ADD `received_at` timestamp(3),
	ADD `read_at` timestamp(3),
	ADD `assigned_at` timestamp(3),
	ADD `reviewed_at` timestamp(3),
	ADD `responded_at` timestamp(3),
	ADD `resolved_at` timestamp(3),
	ADD `closed_at` timestamp(3),
	ADD `archived_at` timestamp(3),
	ADD `last_updated_at` timestamp(3);--> statement-breakpoint
ALTER TABLE `contact_messages`
	ADD CONSTRAINT `contact_messages_assigned_admin_id_users_id_fk`
	FOREIGN KEY (`assigned_admin_id`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint

CREATE TABLE `communication_notes` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`record_type` varchar(32) NOT NULL,
	`record_id` bigint unsigned NOT NULL,
	`note` text NOT NULL,
	`author_id` bigint unsigned,
	`created_at` timestamp(3) NOT NULL DEFAULT (now()),
	CONSTRAINT `communication_notes_id` PRIMARY KEY(`id`)
);--> statement-breakpoint
CREATE TABLE `communication_events` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`record_type` varchar(32) NOT NULL,
	`record_id` bigint unsigned NOT NULL,
	`event_type` varchar(48) NOT NULL,
	`actor_id` bigint unsigned,
	`details` text,
	`created_at` timestamp(3) NOT NULL DEFAULT (now()),
	CONSTRAINT `communication_events_id` PRIMARY KEY(`id`)
);--> statement-breakpoint
ALTER TABLE `communication_notes`
	ADD CONSTRAINT `communication_notes_author_id_users_id_fk`
	FOREIGN KEY (`author_id`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `communication_events`
	ADD CONSTRAINT `communication_events_actor_id_users_id_fk`
	FOREIGN KEY (`actor_id`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `ix_communication_notes_record` ON `communication_notes` (`record_type`,`record_id`);--> statement-breakpoint
CREATE INDEX `ix_communication_events_record` ON `communication_events` (`record_type`,`record_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `ux_volunteer_applications_submission_key` ON `volunteer_applications` (`submission_key`);--> statement-breakpoint
CREATE UNIQUE INDEX `ux_partnership_enquiries_submission_key` ON `partnership_enquiries` (`submission_key`);--> statement-breakpoint
CREATE UNIQUE INDEX `ux_contact_messages_submission_key` ON `contact_messages` (`submission_key`);
