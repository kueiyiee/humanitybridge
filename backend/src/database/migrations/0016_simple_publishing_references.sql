ALTER TABLE `cms_content`
  ADD COLUMN `publication_reference` varchar(30);
--> statement-breakpoint
CREATE UNIQUE INDEX `ux_cms_content_publication_reference`
  ON `cms_content` (`publication_reference`);
--> statement-breakpoint
UPDATE `cms_content`
SET `publication_reference` = CONCAT('HBS-', YEAR(COALESCE(`created_at`, NOW())),'-',LPAD(`id`, 6, '0'))
WHERE `publication_reference` IS NULL;
