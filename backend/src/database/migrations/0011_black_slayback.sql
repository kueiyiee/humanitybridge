CREATE TABLE `external_contribution_records` (
  `id` bigint unsigned AUTO_INCREMENT NOT NULL,
  `donation_id` bigint unsigned NOT NULL,
  `submitted_by` bigint unsigned NOT NULL,
  `evidence_media_id` bigint unsigned NOT NULL,
  `bank_name` varchar(120) NOT NULL,
  `bank_reference` varchar(120) NOT NULL,
  `transfer_date` timestamp(3) NOT NULL,
  `notes` text NOT NULL,
  `status` varchar(24) NOT NULL DEFAULT 'PENDING_REVIEW',
  `reviewed_by` bigint unsigned,
  `verification_notes` text,
  `receipt_number` varchar(64),
  `reviewed_at` timestamp(3),
  `receipt_issued_at` timestamp(3),
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT `external_contribution_records_id` PRIMARY KEY(`id`),
  CONSTRAINT `ux_external_contribution_donation` UNIQUE(`donation_id`),
  CONSTRAINT `ux_external_contribution_bank_reference` UNIQUE(`bank_name`, `bank_reference`),
  CONSTRAINT `ux_external_contribution_receipt` UNIQUE(`receipt_number`),
  CONSTRAINT `fk_ext_contrib_donation`
    FOREIGN KEY (`donation_id`) REFERENCES `donations`(`id`) ON DELETE NO ACTION ON UPDATE NO ACTION,
  CONSTRAINT `fk_ext_contrib_submitter`
    FOREIGN KEY (`submitted_by`) REFERENCES `users`(`id`) ON DELETE NO ACTION ON UPDATE NO ACTION,
  CONSTRAINT `fk_ext_contrib_evidence`
    FOREIGN KEY (`evidence_media_id`) REFERENCES `media_files`(`id`) ON DELETE NO ACTION ON UPDATE NO ACTION,
  CONSTRAINT `fk_ext_contrib_reviewer`
    FOREIGN KEY (`reviewed_by`) REFERENCES `users`(`id`) ON DELETE NO ACTION ON UPDATE NO ACTION
);--> statement-breakpoint
CREATE INDEX `ix_external_contribution_status` ON `external_contribution_records` (`status`);--> statement-breakpoint
CREATE INDEX `ix_external_contribution_submitter` ON `external_contribution_records` (`submitted_by`);
