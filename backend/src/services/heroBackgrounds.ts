import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import type { HeroBackgroundItemInput } from '../../../packages/shared/contracts/heroBackground';
import { db, schema, nowUtc } from '../database/index';
import { AppError } from '../middleware/errorHandler';
import { env } from '../config/env';
import { getImageDimensions, hasValidMagicSignature, validateHeroImageDimensions } from '../utils/fileValidation';
import { readPublicMedia } from './mediaStorage';

async function getCollectionItems(collectionId: number, publicOnly = false) {
  const rows = await db.select({
    mediaId: schema.heroBackgroundItems.mediaId,
    originalFilename: schema.heroBackgroundItems.originalFilename,
    altText: schema.heroBackgroundItems.altText,
    description: schema.heroBackgroundItems.description,
    displayOrder: schema.heroBackgroundItems.displayOrder,
    isActive: schema.heroBackgroundItems.isActive,
    publicationStatus: schema.heroBackgroundItems.publicationStatus,
    focalX: schema.heroBackgroundItems.focalX,
    focalY: schema.heroBackgroundItems.focalY,
    mimeType: schema.mediaFiles.mimeType,
    sizeBytes: schema.mediaFiles.sizeBytes,
    safeFilename: schema.mediaFiles.safeFilename,
  }).from(schema.heroBackgroundItems)
    .innerJoin(schema.mediaFiles, eq(schema.heroBackgroundItems.mediaId, schema.mediaFiles.id))
    .where(and(
      eq(schema.heroBackgroundItems.collectionId, collectionId),
      publicOnly ? eq(schema.heroBackgroundItems.isActive, true) : undefined,
      publicOnly ? eq(schema.heroBackgroundItems.publicationStatus, 'PUBLISHED') : undefined,
      publicOnly ? eq(schema.mediaFiles.storageScope, 'PUBLIC_SITE') : undefined,
    ))
    .orderBy(asc(schema.heroBackgroundItems.displayOrder));
  return rows;
}

function adminItem(item: Awaited<ReturnType<typeof getCollectionItems>>[number]) {
  return {
    mediaId: item.mediaId,
    originalFilename: item.originalFilename,
    description: item.description,
    displayOrder: item.displayOrder,
    isActive: item.isActive,
    publicationStatus: item.publicationStatus,
    focalX: item.focalX,
    focalY: item.focalY,
    altText: item.altText,
    mimeType: item.mimeType,
    sizeBytes: item.sizeBytes,
    previewUrl: `/api/v1/media/site-preview/${item.mediaId}`,
  };
}

export async function getHeroBackgroundAdminState(userId: number) {
  const [publishedCollections, draftCollections] = await Promise.all([
    db.select().from(schema.heroBackgroundCollections).where(and(
      eq(schema.heroBackgroundCollections.status, 'PUBLISHED'),
      eq(schema.heroBackgroundCollections.isCurrent, true),
    )).orderBy(desc(schema.heroBackgroundCollections.publishedAt)).limit(1),
    db.select().from(schema.heroBackgroundCollections).where(and(
      eq(schema.heroBackgroundCollections.status, 'DRAFT'),
      eq(schema.heroBackgroundCollections.createdBy, userId),
    )).orderBy(desc(schema.heroBackgroundCollections.updatedAt)).limit(1),
  ]);
  const published = publishedCollections[0] || null;
  const draft = draftCollections[0] || null;
  const [publishedItems, draftItems] = await Promise.all([
    published ? getCollectionItems(published.id) : [],
    draft ? getCollectionItems(draft.id) : [],
  ]);
  return {
    maximumActivePhotos: env.heroBackgroundMaxActivePhotos,
    published: published ? {
      id: published.id,
      publishedAt: published.publishedAt,
      publishedBy: published.publishedBy,
      items: publishedItems.map(adminItem),
    } : null,
    draft: draft ? {
      id: draft.id,
      updatedAt: draft.updatedAt,
      items: draftItems.map(adminItem),
    } : null,
  };
}

export async function getPublicHeroBackgrounds() {
  const collections = await db.select({
    id: schema.heroBackgroundCollections.id,
    publishedAt: schema.heroBackgroundCollections.publishedAt,
  }).from(schema.heroBackgroundCollections).where(and(
    eq(schema.heroBackgroundCollections.status, 'PUBLISHED'),
    eq(schema.heroBackgroundCollections.isCurrent, true),
  )).orderBy(desc(schema.heroBackgroundCollections.publishedAt)).limit(1);
  const current = collections[0];
  if (!current) return { collectionId: null, publishedAt: null, images: [], fallbackImages: [] };
  const images = await getCollectionItems(current.id, true);
  let fallbackImages: Awaited<ReturnType<typeof getCollectionItems>> = [];
  const fallbacks = await db.select({
    id: schema.heroBackgroundCollections.id,
    publishedAt: schema.heroBackgroundCollections.publishedAt,
  }).from(schema.heroBackgroundCollections)
    .innerJoin(
      schema.heroBackgroundItems,
      eq(schema.heroBackgroundItems.collectionId, schema.heroBackgroundCollections.id),
    )
    .innerJoin(
      schema.mediaFiles,
      eq(schema.heroBackgroundItems.mediaId, schema.mediaFiles.id),
    )
    .where(and(
        eq(schema.heroBackgroundCollections.status, 'PUBLISHED'),
        eq(schema.heroBackgroundCollections.isCurrent, false),
        eq(schema.heroBackgroundItems.publicationStatus, 'PUBLISHED'),
        eq(schema.heroBackgroundItems.isActive, true),
        eq(schema.mediaFiles.storageScope, 'PUBLIC_SITE'),
      )).orderBy(desc(schema.heroBackgroundCollections.publishedAt));
  const seenFallbackIds = new Set<number>();
  for (const fallback of fallbacks) {
    if (seenFallbackIds.has(fallback.id)) continue;
    seenFallbackIds.add(fallback.id);
    fallbackImages = await getCollectionItems(fallback.id, true);
    if (fallbackImages.length) break;
  }
  const toPublicImage = (image: (typeof images)[number]) => ({
    mediaId: image.mediaId,
    altText: image.altText,
    description: image.description,
    displayOrder: image.displayOrder,
    focalX: image.focalX,
    focalY: image.focalY,
    url: `/api/v1/media/public/${image.safeFilename}`,
  });
  return {
    collectionId: current.id,
    publishedAt: current.publishedAt,
    images: images.map(toPublicImage),
    fallbackImages: fallbackImages.map(toPublicImage),
  };
}

async function validateItems(items: HeroBackgroundItemInput[], userId: number): Promise<HeroBackgroundItemInput[]> {
  const activeItems = items.filter((item) => item.isActive);
  if (activeItems.length > env.heroBackgroundMaxActivePhotos) {
    throw new AppError(400, `A maximum of ${env.heroBackgroundMaxActivePhotos} active hero photographs is allowed.`);
  }
  if (!items.length) return [];

  const mediaIds = items.map((item) => item.mediaId);
  const files = await db.select({
    id: schema.mediaFiles.id,
    storageScope: schema.mediaFiles.storageScope,
    mimeType: schema.mediaFiles.mimeType,
    uploadedBy: schema.mediaFiles.uploadedBy,
    safeFilename: schema.mediaFiles.safeFilename,
    originalFilename: schema.mediaFiles.originalFilename,
  }).from(schema.mediaFiles).where(inArray(schema.mediaFiles.id, mediaIds));
  if (files.length !== mediaIds.length || files.some((file) =>
    file.storageScope !== 'PUBLIC_SITE' || !file.mimeType.startsWith('image/'),
  )) {
    throw new AppError(400, 'Every hero photograph must be an image in the managed public-site media library.');
  }

  const [currentPublished] = await db.select({ id: schema.heroBackgroundCollections.id })
    .from(schema.heroBackgroundCollections).where(and(
      eq(schema.heroBackgroundCollections.status, 'PUBLISHED'),
      eq(schema.heroBackgroundCollections.isCurrent, true),
    )).limit(1);
  const publishedMediaIds = currentPublished
    ? (await db.select({ mediaId: schema.heroBackgroundItems.mediaId })
      .from(schema.heroBackgroundItems)
      .where(eq(schema.heroBackgroundItems.collectionId, currentPublished.id))).map(({ mediaId }) => mediaId)
    : [];
  const ownedDraft = await db.select({ id: schema.heroBackgroundCollections.id })
    .from(schema.heroBackgroundCollections).where(and(
      eq(schema.heroBackgroundCollections.status, 'DRAFT'),
      eq(schema.heroBackgroundCollections.createdBy, userId),
    )).limit(1);
  const draftMediaIds = ownedDraft[0]
    ? (await db.select({ mediaId: schema.heroBackgroundItems.mediaId })
      .from(schema.heroBackgroundItems)
      .where(eq(schema.heroBackgroundItems.collectionId, ownedDraft[0].id))).map(({ mediaId }) => mediaId)
    : [];
  const permittedExistingMediaIds = new Set([...publishedMediaIds, ...draftMediaIds]);
  const unauthorized = files.find((file) =>
    file.uploadedBy !== userId && !permittedExistingMediaIds.has(file.id),
  );
  if (unauthorized) {
    throw new AppError(403, 'Only photographs you uploaded or already used in the active homepage collection may be selected.');
  }
  const existingOriginalNames = new Map<number, string>();
  const existingCollections = [...(currentPublished ? [currentPublished.id] : []), ...(ownedDraft[0] ? [ownedDraft[0].id] : [])];
  if (existingCollections.length) {
    const existingRows = await db.select({
      mediaId: schema.heroBackgroundItems.mediaId,
      originalFilename: schema.heroBackgroundItems.originalFilename,
    }).from(schema.heroBackgroundItems).where(inArray(schema.heroBackgroundItems.collectionId, existingCollections));
    existingRows.forEach((row) => existingOriginalNames.set(row.mediaId, row.originalFilename));
  }
  const originalNamesByMediaId = new Map(files.map((file) => [
    file.id,
    file.originalFilename || existingOriginalNames.get(file.id) || file.safeFilename,
  ]));
  return items.map((item) => ({
    ...item,
    originalFilename: originalNamesByMediaId.get(item.mediaId)!,
  }));
}

async function persistCollection(
  userId: number,
  items: HeroBackgroundItemInput[],
  publish: boolean,
): Promise<void> {
  const verifiedItems = await validateItems(items, userId);
  if (publish) {
    const activeFiles = verifiedItems.filter((item) => item.isActive);
    const fileRows = activeFiles.length
      ? await db.select({
          id: schema.mediaFiles.id,
          safeFilename: schema.mediaFiles.safeFilename,
          mimeType: schema.mediaFiles.mimeType,
        }).from(schema.mediaFiles).where(inArray(
          schema.mediaFiles.id,
          activeFiles.map((item) => item.mediaId),
        ))
      : [];
    for (const file of fileRows) {
      const contents = await readPublicMedia(file.safeFilename);
      if (!contents || !hasValidMagicSignature(contents, file.mimeType) ||
        !validateHeroImageDimensions(getImageDimensions(contents, file.mimeType))) {
        throw new AppError(400, 'A selected active photograph is missing, invalid, or outside the supported image dimensions. The current homepage collection has not been changed.');
      }
    }
  }

  const ts = nowUtc();
  await db.transaction(async (tx) => {
    let [draft] = await tx.select({ id: schema.heroBackgroundCollections.id })
      .from(schema.heroBackgroundCollections).where(and(
        eq(schema.heroBackgroundCollections.status, 'DRAFT'),
        eq(schema.heroBackgroundCollections.createdBy, userId),
      )).orderBy(desc(schema.heroBackgroundCollections.updatedAt)).limit(1);
    if (!draft) {
      await tx.insert(schema.heroBackgroundCollections).values({
        status: 'DRAFT',
        isCurrent: false,
        createdBy: userId,
        publishedBy: null,
        createdAt: ts,
        updatedAt: ts,
        publishedAt: null,
      });
      [draft] = await tx.select({ id: schema.heroBackgroundCollections.id })
        .from(schema.heroBackgroundCollections).where(and(
          eq(schema.heroBackgroundCollections.status, 'DRAFT'),
          eq(schema.heroBackgroundCollections.createdBy, userId),
        )).orderBy(desc(schema.heroBackgroundCollections.id)).limit(1);
    }
    if (!draft) throw new AppError(500, 'The homepage photograph collection could not be saved.');

    await tx.delete(schema.heroBackgroundItems)
      .where(eq(schema.heroBackgroundItems.collectionId, draft.id));
    if (items.length) {
      await tx.insert(schema.heroBackgroundItems).values(verifiedItems.map((item) => ({
        collectionId: draft.id,
        mediaId: item.mediaId,
        originalFilename: item.originalFilename,
        altText: item.altText,
        description: item.description,
        displayOrder: item.displayOrder,
        isActive: item.isActive,
        publicationStatus: publish ? 'PUBLISHED' : 'DRAFT',
        focalX: item.focalX,
        focalY: item.focalY,
        updatedBy: userId,
        createdAt: ts,
        updatedAt: ts,
      })));
    }
    await tx.update(schema.heroBackgroundCollections).set({
      updatedAt: ts,
    }).where(eq(schema.heroBackgroundCollections.id, draft.id));

    if (publish) {
      await tx.update(schema.heroBackgroundCollections).set({
        isCurrent: false,
      }).where(and(
        eq(schema.heroBackgroundCollections.status, 'PUBLISHED'),
        eq(schema.heroBackgroundCollections.isCurrent, true),
      ));
      await tx.update(schema.heroBackgroundCollections).set({
        status: 'PUBLISHED',
        isCurrent: true,
        publishedBy: userId,
        publishedAt: ts,
        updatedAt: ts,
      }).where(eq(schema.heroBackgroundCollections.id, draft.id));
    }
  });
}

export function saveHeroBackgroundDraft(userId: number, items: HeroBackgroundItemInput[]) {
  return persistCollection(userId, items, false);
}

export function publishHeroBackgroundCollection(userId: number, items: HeroBackgroundItemInput[]) {
  return persistCollection(userId, items, true);
}
