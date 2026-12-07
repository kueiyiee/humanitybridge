import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { Router } from 'express';
import multer from 'multer';
import { and, eq, gt, inArray, isNull, like, lte, or } from 'drizzle-orm';
import { db, schema, nowUtc } from '../database/index';
import { env } from '../config/env';
import { type AuthenticatedRequest, requireAuth } from '../middleware/auth';
import { AppError, asyncHandler } from '../middleware/errorHandler';
import { signHmac, verifyHmac } from '../utils/crypto';
import { DASHBOARD_ROLES, hasPermission } from '../../../packages/shared/types/index';
import { getImageDimensions, hasValidMagicSignature, validateHeroImageDimensions } from '../utils/fileValidation';
import { deletePublicMedia, readPublicMedia, storePublicMedia } from '../services/mediaStorage';
import { getAdminSiteContent, getPublicSiteContent } from '../services/publicSiteContent';
import { getPublicHeroBackgrounds } from '../services/heroBackgrounds';
import { PUBLIC_SITE_CONTENT_SETTING_KEY } from '../../../packages/shared/contracts/siteContent';

const router = Router();

async function assertPrivateEvidenceAccess(
  user: NonNullable<AuthenticatedRequest['user']>,
  file: typeof schema.mediaFiles.$inferSelect,
) {
  if (file.storageScope === 'PRIVATE_STORY_CONSENT') {
    if (!hasPermission(user.role, 'admin:safeguarding:manage')) {
      throw new AppError(403, 'Only authorised safeguarding reviewers can access story consent documents');
    }
    const [linkedConsent] = await db.select({ id: schema.storyConsents.id })
      .from(schema.storyConsents)
      .where(eq(schema.storyConsents.consentEvidenceMediaId, file.id))
      .limit(1);
    if (!linkedConsent) throw new AppError(404, 'Story consent evidence is not attached to an active record');
    return;
  }
  if (file.storageScope === 'PRIVATE_CAMPAIGN_EVIDENCE') {
    const [report] = await db.select({
      coordinatorId: schema.campaignImpactReports.coordinatorId,
      reviewerId: schema.campaigns.reviewerId,
    }).from(schema.campaignImpactReports)
      .innerJoin(schema.campaigns, eq(schema.campaignImpactReports.campaignId, schema.campaigns.id))
      .where(eq(schema.campaignImpactReports.evidenceMediaId, file.id))
      .limit(1);
    if (!report) throw new AppError(404, 'Campaign evidence is not attached to an impact report');
    const isAssignedReviewer = hasPermission(user.role, 'admin:campaigns:approve') &&
      report.reviewerId === user.id;
    if (user.role !== DASHBOARD_ROLES.PLATFORM_ADMIN && !isAssignedReviewer &&
      user.id !== report.coordinatorId && file.uploadedBy !== user.id) {
      throw new AppError(403, 'You are not authorised to access this campaign evidence');
    }
    return;
  }
  if (user.role === DASHBOARD_ROLES.PLATFORM_ADMIN || file.uploadedBy === user.id) return;
  if (!hasPermission(user.role, 'admin:cases:confidential')) {
    throw new AppError(403, 'Access denied to confidential evidence file');
  }
  const linkedCases = await db.select({ regionName: schema.communityLocations.regionName })
    .from(schema.caseDocuments)
    .innerJoin(schema.humanitarianCases, eq(schema.caseDocuments.caseId, schema.humanitarianCases.id))
    .innerJoin(schema.communityLocations, eq(schema.humanitarianCases.locationId, schema.communityLocations.id))
    .where(eq(schema.caseDocuments.storageKey, file.safeFilename));
  const hasAssignedRegion = linkedCases.some(({ regionName }) =>
    Boolean(user.region && regionName &&
      user.region.trim().toLocaleLowerCase() === regionName.trim().toLocaleLowerCase()),
  );
  if (!hasAssignedRegion) throw new AppError(403, 'Evidence is outside your assigned region');
}

fs.mkdirSync(env.privateStorageDir, { recursive: true });
if (env.mediaStorageProvider === 'local') fs.mkdirSync(env.publicMediaDir, { recursive: true });

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
  'application/pdf',
]);

const ALLOWED_FILE_TYPES: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.pdf': 'application/pdf',
};

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_MIME_TYPES.has(file.mimetype) || ALLOWED_FILE_TYPES[ext] !== file.mimetype) {
      return cb(new AppError(400, 'Unsupported or unsafe file type. Allowed: JPG, PNG, WebP, PDF.'));
    }
    cb(null, true);
  },
});


router.post(
  '/upload',
  requireAuth,
  upload.single('file'),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    if (!req.file) throw new AppError(400, 'No file uploaded');
    const requestedScope = req.body?.scope;
    if (requestedScope && ![
      'PUBLIC_STORY',
      'PUBLIC_CAMPAIGN',
      'PUBLIC_SITE',
      'PRIVATE_CASE_EVIDENCE',
      'PRIVATE_STORY_CONSENT',
      'PRIVATE_CAMPAIGN_EVIDENCE',
    ].includes(requestedScope)) {
      throw new AppError(400, 'Invalid media storage scope');
    }
    if (!hasValidMagicSignature(req.file.buffer, req.file.mimetype)) {
      throw new AppError(400, 'File content signature does not match declared MIME type');
    }
    if (requestedScope === 'PUBLIC_SITE' && req.body?.purpose === 'HERO_BACKGROUND' &&
      !validateHeroImageDimensions(getImageDimensions(req.file.buffer, req.file.mimetype))) {
      throw new AppError(400, 'Hero photographs must be valid images between 640x360 and 12,000x8,000 pixels, with a maximum of 60 megapixels.');
    }

    const scope = requestedScope || 'PRIVATE_CASE_EVIDENCE';
    const hasCampaignPermission = hasPermission(req.user!.role, 'admin:campaigns:manage');
    const hasSiteContentPermission = hasPermission(req.user!.role, 'admin:settings:manage');
    const canUploadPublicMedia = hasPermission(req.user!.role, 'admin:stories:moderate') ||
      hasPermission(req.user!.role, 'admin:stories:publish') ||
      hasPermission(req.user!.role, 'admin:news:manage') ||
      hasPermission(req.user!.role, 'admin:news:publish') ||
      hasPermission(req.user!.role, 'coordinator:content:submit') ||
      hasCampaignPermission;
    if (scope === 'PUBLIC_STORY' && !canUploadPublicMedia) {
      throw new AppError(403, 'Your account is not authorised to upload public content media');
    }
    if (scope === 'PUBLIC_CAMPAIGN' && !hasCampaignPermission) {
      throw new AppError(403, 'Campaign management permission is required to upload campaign images');
    }
    if (scope === 'PUBLIC_SITE' && !hasSiteContentPermission) {
      throw new AppError(403, 'Website content management permission is required to upload public site media');
    }
    if (scope === 'PRIVATE_CASE_EVIDENCE' &&
      req.user!.role !== DASHBOARD_ROLES.PLATFORM_ADMIN &&
      req.user!.role !== DASHBOARD_ROLES.COMMUNITY_COORDINATOR) {
      throw new AppError(403, 'Your account is not authorised to upload platform media');
    }
    if (scope === 'PRIVATE_STORY_CONSENT' &&
      !hasPermission(req.user!.role, 'admin:stories:moderate') &&
      !hasPermission(req.user!.role, 'admin:safeguarding:manage')) {
      throw new AppError(403, 'Your account is not authorised to upload story consent evidence');
    }
    const campaignId = Number(req.body?.campaignId);
    if (scope === 'PRIVATE_CAMPAIGN_EVIDENCE') {
      if (!Number.isSafeInteger(campaignId) || campaignId < 1) {
        throw new AppError(400, 'Select the campaign this private evidence belongs to');
      }
      const [campaign] = await db.select({ id: schema.campaigns.id })
        .from(schema.campaigns)
        .where(and(eq(schema.campaigns.id, campaignId), isNull(schema.campaigns.deletedAt)))
        .limit(1);
      if (!campaign) throw new AppError(404, 'Campaign not found');
      if (!hasCampaignPermission) {
        const [assignment] = await db.select({ id: schema.campaignAssignments.id })
          .from(schema.campaignAssignments)
          .where(and(
            eq(schema.campaignAssignments.campaignId, campaignId),
            eq(schema.campaignAssignments.coordinatorId, req.user!.id),
            isNull(schema.campaignAssignments.endedAt),
          ))
          .limit(1);
        if (req.user!.role !== DASHBOARD_ROLES.COMMUNITY_COORDINATOR || !assignment) {
          throw new AppError(403, 'Only the assigned coordinator or an authorised campaign administrator may upload report evidence');
        }
      }
    }
    if (['PUBLIC_STORY', 'PUBLIC_CAMPAIGN', 'PUBLIC_SITE'].includes(scope) && req.file.mimetype === 'application/pdf') {
      throw new AppError(400, 'Public content media must be a supported image format');
    }
    if (scope === 'PUBLIC_CAMPAIGN' || scope === 'PUBLIC_SITE') {
      const altText = String(req.body?.altText || '').trim();
      const meaningfulCharacters = Array.from(altText)
        .filter((character) => character.toLowerCase() !== character.toUpperCase()).length;
      if (altText.length < 10 || meaningfulCharacters < 3) {
        throw new AppError(400, 'Provide a meaningful image description of at least 10 characters');
      }
    }

    const ext = path.extname(req.file.originalname).toLowerCase();
    const safeFilename = `${crypto.randomUUID()}${ext}`;
    const targetDir = ['PUBLIC_STORY', 'PUBLIC_CAMPAIGN', 'PUBLIC_SITE'].includes(scope)
      ? env.publicMediaDir
      : env.privateStorageDir;
    const diskPath = path.join(targetDir, safeFilename);

    let fileRecord: typeof schema.mediaFiles.$inferSelect | undefined;
    try {
      if (['PUBLIC_STORY', 'PUBLIC_CAMPAIGN', 'PUBLIC_SITE'].includes(scope)) {
        await storePublicMedia(safeFilename, req.file.buffer, req.file.mimetype);
      } else {
        await fs.promises.writeFile(diskPath, req.file.buffer, { flag: 'wx', mode: 0o600 });
      }

      await db.insert(schema.mediaFiles).values({
        storageScope: scope,
        safeFilename,
        originalFilename: path.basename(req.file.originalname).slice(0, 255),
        mimeType: req.file.mimetype,
        sizeBytes: req.file.size,
        uploadedBy: req.user!.id,
        altText: String(req.body?.altText || '').slice(0, 240) || null,
        createdAt: nowUtc(),
      });

      const createdRows = await db
        .select()
        .from(schema.mediaFiles)
        .where(eq(schema.mediaFiles.safeFilename, safeFilename))
        .limit(1);
      fileRecord = createdRows[0];
      if (!fileRecord) throw new Error('Media metadata could not be confirmed after upload');
    } catch (error) {
      try {
        if (['PUBLIC_STORY', 'PUBLIC_CAMPAIGN', 'PUBLIC_SITE'].includes(scope)) await deletePublicMedia(safeFilename);
        else await fs.promises.unlink(diskPath);
      } catch (cleanupError) {
        throw new AggregateError(
          [error, cleanupError],
          'Media upload failed and its incomplete storage object could not be removed',
        );
      }
      throw error;
    }

    const publicUrl = ['PUBLIC_STORY', 'PUBLIC_CAMPAIGN', 'PUBLIC_SITE'].includes(scope)
      ? `/api/v1/media/public/${safeFilename}`
      : null;
    return res.status(201).json({
      success: true,
      message: 'File securely validated and stored',
      data: {
        id: fileRecord.id,
        storageScope: scope,
        safeFilename,
        originalFilename: fileRecord.originalFilename,
        publicUrl,
      },
    });
  }),
);

router.get(
  '/campaign-preview/:id',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    if (!hasPermission(req.user!.role, 'admin:campaigns:manage')) {
      throw new AppError(403, 'Campaign management permission is required to preview campaign media');
    }
    const mediaId = Number(req.params.id);
    if (!Number.isSafeInteger(mediaId) || mediaId < 1) throw new AppError(400, 'Invalid media identifier');
    const [file] = await db.select().from(schema.mediaFiles)
      .where(and(
        eq(schema.mediaFiles.id, mediaId),
        eq(schema.mediaFiles.storageScope, 'PUBLIC_CAMPAIGN'),
      ))
      .limit(1);
    if (!file) throw new AppError(404, 'Campaign image not found');
    const contents = await readPublicMedia(file.safeFilename);
    if (!contents) throw new AppError(404, 'Campaign image is missing from media storage');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.type(file.mimeType);
    return res.send(contents);
  }),
);

router.get(
  '/site-preview/:id',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    if (!hasPermission(req.user!.role, 'admin:settings:manage')) {
      throw new AppError(403, 'Website content management permission is required to preview site media');
    }
    const mediaId = Number(req.params.id);
    if (!Number.isSafeInteger(mediaId) || mediaId < 1) throw new AppError(400, 'Invalid media identifier');
    const [file] = await db.select().from(schema.mediaFiles)
      .where(and(
        eq(schema.mediaFiles.id, mediaId),
        eq(schema.mediaFiles.storageScope, 'PUBLIC_SITE'),
      ))
      .limit(1);
    if (!file) throw new AppError(404, 'Website image not found');
    const contents = await readPublicMedia(file.safeFilename);
    if (!contents) throw new AppError(404, 'Website image is missing from media storage');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.type(file.mimeType);
    return res.send(contents);
  }),
);

router.get(
  '/public/:filename',
  asyncHandler(async (req, res) => {
    const filename = path.basename(String(req.params.filename));
    const mediaRows = await db.select().from(schema.mediaFiles)
      .where(eq(schema.mediaFiles.safeFilename, filename)).limit(1);
    const media = mediaRows[0];
    if (!media || !['PUBLIC_STORY', 'PUBLIC_CAMPAIGN', 'PUBLIC_SITE'].includes(media.storageScope)) {
      throw new AppError(404, 'Media file not found');
    }

    const publicStory = await db.select({ id: schema.stories.id })
      .from(schema.stories)
      .innerJoin(schema.storyConsents, eq(schema.stories.id, schema.storyConsents.storyId))
      .leftJoin(schema.storyMedia, eq(schema.storyMedia.storyId, schema.stories.id))
      .where(and(
        or(
          eq(schema.stories.coverImageUrl, `/api/v1/media/public/${filename}`),
          eq(schema.storyMedia.url, `/api/v1/media/public/${filename}`),
        ),
        eq(schema.stories.status, 'PUBLISHED'),
        eq(schema.storyConsents.consentStory, true),
        eq(schema.storyConsents.consentMedia, true),
        or(eq(schema.stories.isMinorSubject, false), eq(schema.storyConsents.guardianConsentRecorded, true)),
        isNull(schema.storyConsents.withdrawnAt),
        isNull(schema.stories.deletedAt),
      ))
      .limit(1);
    if (!publicStory[0]) {
      if (media.storageScope === 'PUBLIC_CAMPAIGN') {
        const publicCampaign = await db.select({ id: schema.campaigns.id })
          .from(schema.campaigns)
          .where(and(
            inArray(schema.campaigns.status, ['ACTIVE', 'COMPLETED']),
            isNull(schema.campaigns.deletedAt),
            or(
              eq(schema.campaigns.coverImageUrl, `/api/v1/media/public/${filename}`),
              like(schema.campaigns.galleryJson, `%/api/v1/media/public/${filename}%`),
            ),
          ))
          .limit(1);
        if (!publicCampaign[0]) throw new AppError(404, 'Campaign image is not approved for public publication');
      } else if (media.storageScope === 'PUBLIC_SITE') {
        const [content, heroBackgrounds] = await Promise.all([
          getPublicSiteContent(),
          getPublicHeroBackgrounds(),
        ]);
        const heroCollectionReference = [...heroBackgrounds.images, ...heroBackgrounds.fallbackImages]
          .some((image) => image.mediaId === media.id);
        if ((!content || content.hero.imageMediaId !== media.id) && !heroCollectionReference) {
          throw new AppError(404, 'Website image is not currently approved for public publication');
        }
      } else {
        const now = nowUtc();
        const publicContent = await db.select({ id: schema.cmsContent.id })
          .from(schema.cmsContent)
          .where(and(
            isNull(schema.cmsContent.deletedAt),
            or(
              eq(schema.cmsContent.status, 'PUBLISHED'),
              and(
                eq(schema.cmsContent.status, 'SCHEDULED'),
                lte(schema.cmsContent.scheduledAt, now),
              ),
            ),
            or(isNull(schema.cmsContent.expiresAt), gt(schema.cmsContent.expiresAt, now)),
            or(
              eq(schema.cmsContent.coverImageUrl, `/api/v1/media/public/${filename}`),
              like(schema.cmsContent.bodyJson, `%/api/v1/media/public/${filename}%`),
              like(schema.cmsContent.attachmentsJson, `%/api/v1/media/public/${filename}%`),
            ),
          ))
          .limit(1);
        if (!publicContent[0]) throw new AppError(404, 'Media is not approved for public publication');
      }
    }

    const contents = await readPublicMedia(filename);
    if (!contents) throw new AppError(404, 'Media file not found');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    res.type(media.mimeType);
    if (media.mimeType === 'application/pdf') res.setHeader('Content-Disposition', 'attachment');
    return res.send(contents);
  }),
);

router.get(
  '/library',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const canManageCampaigns = hasPermission(req.user!.role, 'admin:campaigns:manage');
    const canManageSiteContent = hasPermission(req.user!.role, 'admin:settings:manage');
    if (!hasPermission(req.user!.role, 'admin:stories:moderate') &&
      !hasPermission(req.user!.role, 'admin:stories:publish') &&
      !hasPermission(req.user!.role, 'admin:news:manage') &&
      !hasPermission(req.user!.role, 'admin:news:publish') &&
      !canManageCampaigns &&
      !canManageSiteContent &&
      !hasPermission(req.user!.role, 'coordinator:content:submit')) {
      throw new AppError(403, 'You are not authorised to browse the public media library');
    }
    const search = String(req.query.q || '').trim().toLowerCase();
    const visibleScopes = [
      ...(canManageCampaigns ? ['PUBLIC_CAMPAIGN'] : []),
      ...(canManageSiteContent ? ['PUBLIC_SITE'] : []),
      ...(hasPermission(req.user!.role, 'admin:stories:moderate') ||
      hasPermission(req.user!.role, 'admin:stories:publish') ||
      hasPermission(req.user!.role, 'admin:news:manage') ||
      hasPermission(req.user!.role, 'admin:news:publish') ||
      hasPermission(req.user!.role, 'coordinator:content:submit') ? ['PUBLIC_STORY'] : []),
    ];
    const files = await db.select({
      id: schema.mediaFiles.id,
      safeFilename: schema.mediaFiles.safeFilename,
      mimeType: schema.mediaFiles.mimeType,
      sizeBytes: schema.mediaFiles.sizeBytes,
      altText: schema.mediaFiles.altText,
      storageScope: schema.mediaFiles.storageScope,
      createdAt: schema.mediaFiles.createdAt,
      uploadedBy: schema.mediaFiles.uploadedBy,
    }).from(schema.mediaFiles)
      .where(inArray(schema.mediaFiles.storageScope, visibleScopes))
      .orderBy(schema.mediaFiles.createdAt);
    const filtered = files.filter((file) => !search || file.safeFilename.toLowerCase().includes(search) ||
      (file.altText || '').toLowerCase().includes(search));
    const urls = filtered.map((file) => `/api/v1/media/public/${file.safeFilename}`);
    const references = urls.length
      ? await db.select({
          url: schema.storyMedia.url,
          storyId: schema.stories.id,
          storyTitle: schema.stories.title,
          storyStatus: schema.stories.status,
        }).from(schema.storyMedia)
          .innerJoin(schema.stories, eq(schema.storyMedia.storyId, schema.stories.id))
          .where(inArray(schema.storyMedia.url, urls))
      : [];
    const covers = urls.length
      ? await db.select({
          url: schema.stories.coverImageUrl,
          storyId: schema.stories.id,
          storyTitle: schema.stories.title,
          storyStatus: schema.stories.status,
        }).from(schema.stories)
          .where(inArray(schema.stories.coverImageUrl, urls))
      : [];
    const campaignUses = filtered.some((file) => file.storageScope === 'PUBLIC_CAMPAIGN')
      ? await db.select({
          id: schema.campaigns.id,
          title: schema.campaigns.title,
          coverMediaId: schema.campaigns.coverMediaId,
          coverImageUrl: schema.campaigns.coverImageUrl,
          galleryJson: schema.campaigns.galleryJson,
          status: schema.campaigns.status,
          deletedAt: schema.campaigns.deletedAt,
        }).from(schema.campaigns)
      : [];
    const contentUses = filtered.length
      ? await db.select({
          id: schema.cmsContent.id,
          title: schema.cmsContent.title,
          status: schema.cmsContent.status,
          coverImageUrl: schema.cmsContent.coverImageUrl,
          bodyJson: schema.cmsContent.bodyJson,
          attachmentsJson: schema.cmsContent.attachmentsJson,
        }).from(schema.cmsContent)
      : [];
    const [siteContentRecord] = canManageSiteContent
      ? await db.select({
          settingValue: schema.systemSettings.settingValue,
          isPublic: schema.systemSettings.isPublic,
        }).from(schema.systemSettings)
          .where(eq(schema.systemSettings.settingKey, PUBLIC_SITE_CONTENT_SETTING_KEY))
          .limit(1)
      : [];
    const heroMediaIds = filtered
      .filter((file) => file.storageScope === 'PUBLIC_SITE')
      .map((file) => file.id);
    const heroBackgroundUses = heroMediaIds.length
      ? await db.select({
          mediaId: schema.heroBackgroundItems.mediaId,
          status: schema.heroBackgroundItems.publicationStatus,
          isActive: schema.heroBackgroundItems.isActive,
          collectionStatus: schema.heroBackgroundCollections.status,
          isCurrent: schema.heroBackgroundCollections.isCurrent,
        }).from(schema.heroBackgroundItems)
          .innerJoin(
            schema.heroBackgroundCollections,
            eq(schema.heroBackgroundItems.collectionId, schema.heroBackgroundCollections.id),
          )
          .where(inArray(schema.heroBackgroundItems.mediaId, heroMediaIds))
      : [];
    const siteContent = siteContentRecord
      ? getAdminSiteContent(siteContentRecord.settingValue)
      : null;
    return res.json({
      success: true,
      message: 'Story media library loaded',
      data: filtered.map((file) => {
        const uses = [...references, ...covers].filter((use) =>
          use.url === `/api/v1/media/public/${file.safeFilename}`,
        );
        const campaignReferences = campaignUses.filter((campaign) =>
          campaign.coverMediaId === file.id ||
          campaign.coverImageUrl === `/api/v1/media/public/${file.safeFilename}` ||
          Boolean(campaign.galleryJson?.includes(`/api/v1/media/public/${file.safeFilename}`)),
        );
        const contentReferences = contentUses.filter((content) =>
          content.coverImageUrl === `/api/v1/media/public/${file.safeFilename}` ||
          Boolean(content.bodyJson?.includes(`/api/v1/media/public/${file.safeFilename}`)) ||
          Boolean(content.attachmentsJson?.includes(`/api/v1/media/public/${file.safeFilename}`)),
        );
        const usedInSite = siteContent?.hero.imageMediaId === file.id;
        const heroUse = heroBackgroundUses.filter((item) => item.mediaId === file.id);
        const usedInHeroBackground = heroUse.length > 0;
        return {
          ...file,
          publicUrl: `/api/v1/media/public/${file.safeFilename}`,
          usageCount: uses.length + campaignReferences.length + contentReferences.length +
            (usedInSite ? 1 : 0) + heroUse.length,
          usedInPublishedContent: uses.some((use) => use.storyStatus === 'PUBLISHED') ||
            campaignReferences.some((use) => use.status === 'ACTIVE' && use.deletedAt === null) ||
            contentReferences.some((use) => ['PUBLISHED', 'SCHEDULED'].includes(use.status)) ||
            (usedInSite && Boolean(siteContentRecord?.isPublic)) ||
            heroUse.some((item) => item.collectionStatus === 'PUBLISHED' && item.status === 'PUBLISHED' && item.isActive),
          stories: uses.map((use) => ({ id: use.storyId, title: use.storyTitle, status: use.storyStatus })),
          campaigns: campaignReferences.map(({ id, title, status }) => ({ id, title, status })),
          content: contentReferences.map(({ id, title, status }) => ({ id, title, status })),
          usedInSite,
          usedInHeroBackground,
        };
      }),
    });
  }),
);

router.delete(
  '/library/:id',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const mediaId = Number(req.params.id);
    if (!Number.isSafeInteger(mediaId) || mediaId < 1) throw new AppError(400, 'Invalid media identifier');
    const [file] = await db.select().from(schema.mediaFiles)
      .where(and(
        eq(schema.mediaFiles.id, mediaId),
        inArray(schema.mediaFiles.storageScope, ['PUBLIC_STORY', 'PUBLIC_CAMPAIGN', 'PUBLIC_SITE']),
      ))
      .limit(1);
    if (!file) throw new AppError(404, 'Public media file not found');

    const canManageFile =
      (file.storageScope === 'PUBLIC_STORY' &&
        (hasPermission(req.user!.role, 'admin:stories:moderate') ||
          hasPermission(req.user!.role, 'admin:stories:publish'))) ||
      (file.storageScope === 'PUBLIC_CAMPAIGN' &&
        hasPermission(req.user!.role, 'admin:campaigns:manage')) ||
      (file.storageScope === 'PUBLIC_SITE' &&
        hasPermission(req.user!.role, 'admin:settings:manage'));
    if (!canManageFile) throw new AppError(403, 'You are not authorised to remove this public media file');

    const publicUrl = `/api/v1/media/public/${file.safeFilename}`;
    const [storyCover, storyGallery, campaignReference, contentReference, siteContentRecord, heroBackgroundReference] = await Promise.all([
      db.select({ id: schema.stories.id }).from(schema.stories)
        .where(eq(schema.stories.coverImageUrl, publicUrl)).limit(1),
      db.select({ id: schema.storyMedia.id }).from(schema.storyMedia)
        .where(eq(schema.storyMedia.url, publicUrl)).limit(1),
      db.select({ id: schema.campaigns.id }).from(schema.campaigns)
        .where(or(
          eq(schema.campaigns.coverMediaId, mediaId),
          eq(schema.campaigns.coverImageUrl, publicUrl),
          like(schema.campaigns.galleryJson, `%${publicUrl}%`),
        )).limit(1),
      db.select({ id: schema.cmsContent.id }).from(schema.cmsContent)
        .where(or(
          eq(schema.cmsContent.coverImageUrl, publicUrl),
          like(schema.cmsContent.bodyJson, `%${publicUrl}%`),
          like(schema.cmsContent.attachmentsJson, `%${publicUrl}%`),
        )).limit(1),
      db.select({ settingValue: schema.systemSettings.settingValue })
        .from(schema.systemSettings)
        .where(eq(schema.systemSettings.settingKey, PUBLIC_SITE_CONTENT_SETTING_KEY))
        .limit(1),
      db.select({ id: schema.heroBackgroundItems.id })
        .from(schema.heroBackgroundItems)
        .where(eq(schema.heroBackgroundItems.mediaId, mediaId))
        .limit(1),
    ]);
    const siteContent = siteContentRecord[0]
      ? getAdminSiteContent(siteContentRecord[0].settingValue)
      : null;
    if (
      storyCover.length ||
      storyGallery.length ||
      campaignReference.length ||
      contentReference.length ||
      heroBackgroundReference.length ||
      siteContent?.hero.imageMediaId === file.id
    ) {
      throw new AppError(409, 'This image is still referenced by content. Replace or remove those references before deleting it.');
    }

    await deletePublicMedia(file.safeFilename);
    await db.delete(schema.mediaFiles).where(eq(schema.mediaFiles.id, mediaId));
    return res.json({ success: true, message: 'Unreferenced public media removed.', data: { id: mediaId } });
  }),
);

// Signed expiring URL generator for confidential case documents (Admin or uploading owner only)
router.get(
  '/private/:id/signed-url',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const fileId = Number(req.params.id);
    const rows = await db.select().from(schema.mediaFiles).where(eq(schema.mediaFiles.id, fileId)).limit(1);
    const file = rows[0];
    if (!file || !['PRIVATE_CASE_EVIDENCE', 'PRIVATE_STORY_CONSENT', 'PRIVATE_CAMPAIGN_EVIDENCE'].includes(file.storageScope)) {
      throw new AppError(404, 'Private evidence file not found');
    }

    await assertPrivateEvidenceAccess(req.user!, file);

    const expires = Date.now() + 5 * 60 * 1000;
    const payload = `${file.id}:${file.safeFilename}:${req.user!.id}:${expires}`;
    const sig = signHmac(payload, env.signedUrlSecret);

    res.setHeader('Cache-Control', 'no-store');
    return res.json({
      success: true,
      message: 'Expiring signed access URL generated (valid for 5 minutes)',
      data: {
        signedUrl: `/api/v1/media/private-access/${file.id}?expires=${expires}&sig=${sig}`,
      },
    });
  }),
);

router.get(
  '/private-access/:id',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const fileId = Number(req.params.id);
    const expires = Number(req.query.expires || 0);
    const sig = String(req.query.sig || '');
    if (!expires || Date.now() > expires) {
      throw new AppError(403, 'Signed file link has expired');
    }

    const rows = await db.select().from(schema.mediaFiles).where(eq(schema.mediaFiles.id, fileId)).limit(1);
    const file = rows[0];
    if (!file || !['PRIVATE_CASE_EVIDENCE', 'PRIVATE_STORY_CONSENT', 'PRIVATE_CAMPAIGN_EVIDENCE'].includes(file.storageScope)) {
      throw new AppError(404, 'Private evidence file not found');
    }
    await assertPrivateEvidenceAccess(req.user!, file);

    const payload = `${file.id}:${file.safeFilename}:${req.user!.id}:${expires}`;
    if (!verifyHmac(payload, sig, env.signedUrlSecret)) {
      throw new AppError(403, 'Invalid file access signature');
    }

    const diskPath = path.join(env.privateStorageDir, path.basename(file.safeFilename));
    if (!fs.existsSync(diskPath)) throw new AppError(404, 'File missing from private storage');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.type(file.mimeType);
    res.setHeader('Content-Disposition', 'attachment');
    return res.sendFile(diskPath);
  }),
);

export default router;
