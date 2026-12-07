import { eq, inArray } from 'drizzle-orm';
import {
  DEFAULT_PUBLIC_SITE_CONTENT,
  PUBLIC_SITE_CONTENT_SETTING_KEY,
  publicSiteContentSchema,
} from '../../../packages/shared/contracts/siteContent';
import { db, schema } from '../database/index';
import { AppError } from '../middleware/errorHandler';

export async function getPublicSiteContent() {
  const [record] = await db.select({
    settingValue: schema.systemSettings.settingValue,
    isPublic: schema.systemSettings.isPublic,
    updatedAt: schema.systemSettings.updatedAt,
  }).from(schema.systemSettings)
    .where(eq(schema.systemSettings.settingKey, PUBLIC_SITE_CONTENT_SETTING_KEY))
    .limit(1);

  if (!record) return null;
  if (!record.isPublic) return null;

  let value: unknown;
  try {
    value = JSON.parse(record.settingValue);
  } catch {
    throw new AppError(500, 'Public website content could not be loaded. An administrator must review its configuration.');
  }
  const parsed = publicSiteContentSchema.safeParse(value);
  if (!parsed.success) {
    throw new AppError(500, 'Public website content could not be loaded. An administrator must review its configuration.');
  }

  let imageUrl: string | null = null;
  const backgroundImages: Array<{ id: number; url: string; altText: string }> = [];
  if (parsed.data.hero.backgroundMediaIds.length) {
    const images = await db.select({
      id: schema.mediaFiles.id,
      safeFilename: schema.mediaFiles.safeFilename,
      storageScope: schema.mediaFiles.storageScope,
      altText: schema.mediaFiles.altText,
    }).from(schema.mediaFiles)
      .where(inArray(schema.mediaFiles.id, parsed.data.hero.backgroundMediaIds));
    const byId = new Map(images.filter((image) => image.storageScope === 'PUBLIC_SITE').map((image) => [image.id, image]));
    for (const id of parsed.data.hero.backgroundMediaIds) {
      const image = byId.get(id);
      if (image) backgroundImages.push({ id, url: `/api/v1/media/public/${image.safeFilename}`, altText: image.altText || 'HumanityBridge SS community photograph' });
    }
  }
  if (parsed.data.hero.imageMediaId !== null) {
    const [image] = await db.select({
      safeFilename: schema.mediaFiles.safeFilename,
      storageScope: schema.mediaFiles.storageScope,
    }).from(schema.mediaFiles)
      .where(eq(schema.mediaFiles.id, parsed.data.hero.imageMediaId))
      .limit(1);
    if (!image || image.storageScope !== 'PUBLIC_SITE') {
      throw new AppError(500, 'The configured homepage image is unavailable. An administrator must select it again.');
    }
    imageUrl = `/api/v1/media/public/${image.safeFilename}`;
  }

  return {
    ...parsed.data,
    hero: {
      ...parsed.data.hero,
      imageUrl,
      backgroundImages,
    },
    updatedAt: record.updatedAt,
  };
}

export function getAdminSiteContent(value: string | undefined) {
  if (!value) return DEFAULT_PUBLIC_SITE_CONTENT;
  try {
    const parsed = publicSiteContentSchema.safeParse(JSON.parse(value));
    if (parsed.success) return parsed.data;
  } catch {
    throw new AppError(500, 'Saved website content is invalid. Review the configuration before editing.');
  }
  throw new AppError(500, 'Saved website content is invalid. Review the configuration before editing.');
}
