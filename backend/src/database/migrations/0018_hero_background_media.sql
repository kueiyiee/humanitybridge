ALTER TABLE `media_files`
  ADD COLUMN `original_filename` varchar(255) NULL;

CREATE TABLE `hero_background_collections` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `status` varchar(16) NOT NULL DEFAULT 'DRAFT',
  `is_current` boolean NOT NULL DEFAULT false,
  `created_by` bigint unsigned NOT NULL,
  `published_by` bigint unsigned NULL,
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `published_at` timestamp(3) NULL,
  PRIMARY KEY (`id`),
  KEY `ix_hero_background_collections_current` (`status`, `is_current`, `published_at`),
  KEY `ix_hero_background_collections_owner` (`created_by`, `status`),
  CONSTRAINT `fk_hero_background_collections_created_by` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_hero_background_collections_published_by` FOREIGN KEY (`published_by`) REFERENCES `users` (`id`)
);

CREATE TABLE `hero_background_items` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `collection_id` bigint unsigned NOT NULL,
  `media_id` bigint unsigned NOT NULL,
  `original_filename` varchar(255) NOT NULL,
  `alt_text` varchar(255) NOT NULL,
  `description` text NOT NULL,
  `display_order` int unsigned NOT NULL,
  `is_active` boolean NOT NULL DEFAULT true,
  `publication_status` varchar(16) NOT NULL DEFAULT 'DRAFT',
  `focal_x` smallint unsigned NOT NULL DEFAULT 50,
  `focal_y` smallint unsigned NOT NULL DEFAULT 50,
  `updated_by` bigint unsigned NOT NULL,
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `ux_hero_background_items_collection_media` (`collection_id`, `media_id`),
  UNIQUE KEY `ux_hero_background_items_collection_order` (`collection_id`, `display_order`),
  KEY `ix_hero_background_items_public` (`collection_id`, `publication_status`, `is_active`, `display_order`),
  CONSTRAINT `fk_hero_background_items_collection` FOREIGN KEY (`collection_id`) REFERENCES `hero_background_collections` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_hero_background_items_media` FOREIGN KEY (`media_id`) REFERENCES `media_files` (`id`),
  CONSTRAINT `fk_hero_background_items_updated_by` FOREIGN KEY (`updated_by`) REFERENCES `users` (`id`)
);
