CREATE TABLE `cms_content_versions` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `content_id` bigint unsigned NOT NULL,
  `version_number` int NOT NULL,
  `snapshot_json` longtext NOT NULL,
  `changed_by` bigint unsigned NULL,
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `ux_cms_content_versions_content_version` (`content_id`, `version_number`),
  KEY `ix_cms_content_versions_content` (`content_id`),
  CONSTRAINT `fk_cms_content_versions_content` FOREIGN KEY (`content_id`) REFERENCES `cms_content` (`id`),
  CONSTRAINT `fk_cms_content_versions_changed_by` FOREIGN KEY (`changed_by`) REFERENCES `users` (`id`)
);
