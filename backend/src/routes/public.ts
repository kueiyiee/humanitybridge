import { Router } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import multer from 'multer';
import rateLimit from 'express-rate-limit';
import { and, asc, desc, eq, inArray, isNull, like, or, sql } from 'drizzle-orm';
import { db, schema, nowUtc, toDatabaseTimestamp } from '../database/index';
import { getImpactSummary, type ImpactReportingPeriod } from '../services/impactReporting';
import {
  contactMessageSchema,
  publicCommunityCommentSchema,
  publicSupportContributionSchema,
  partnershipEnquirySchema,
  safeguardingReportSchema,
  volunteerApplicationSchema,
} from '../../../packages/shared/validation/index';
import { AppError, asyncHandler } from '../middleware/errorHandler';
import { publicStorySafeguardingCondition } from '../utils/storySafeguarding';
import { env } from '../config/env';
import { hasValidMagicSignature } from '../utils/fileValidation';
import {
  getCampaignFinanceSummaries,
  verifiedSuccessfulDonationCondition,
} from '../services/campaignFinance';
import { getPublicSiteContent } from '../services/publicSiteContent';
import { getPublicHeroBackgrounds } from '../services/heroBackgrounds';
import {
  parsePublicPage,
  publicActiveCampaignCondition,
  publicCampaignCondition,
  sanitizePublicSearch,
} from '../utils/publicContent';
import { generateReferenceCode } from '../utils/crypto';
import { createNotification } from '../services/auditService';

const router = Router();

const publicSupportLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many support submissions. Please try again later.', data: null },
});
const publicCommentLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many comments. Please try again later.', data: null },
});
const publicCommentReadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
});
const supportEvidenceUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, callback) => {
    const extension = path.extname(file.originalname).toLowerCase();
    const allowed = new Map([
      ['.jpg', 'image/jpeg'],
      ['.jpeg', 'image/jpeg'],
      ['.png', 'image/png'],
      ['.webp', 'image/webp'],
      ['.avif', 'image/avif'],
      ['.pdf', 'application/pdf'],
    ]);
    if (allowed.get(extension) !== file.mimetype) {
      return callback(new AppError(400, 'Evidence must be a JPG, PNG, WebP, AVIF, or PDF file.'));
    }
    return callback(null, true);
  },
});

async function resolvePublicTarget(resourceType: string, identifier: string, includeCompletedCampaign = false) {
  const numericId = Number(identifier);
  const isNumericId = Number.isSafeInteger(numericId) && numericId > 0;
  if (resourceType === 'STORY') {
    const rows = await db.select({ id: schema.stories.id })
      .from(schema.stories)
      .innerJoin(schema.storyConsents, eq(schema.stories.id, schema.storyConsents.storyId))
      .where(and(
        publicStorySafeguardingCondition(),
        isNumericId ? eq(schema.stories.id, numericId) : eq(schema.stories.slug, identifier),
      ))
      .limit(1);
    return rows[0] ? { storyId: Number(rows[0].id), caseId: null, campaignId: null } : null;
  }
  if (resourceType === 'CASE') {
    const rows = await db.select({ id: schema.humanitarianCases.id })
      .from(schema.humanitarianCases)
      .where(and(
        eq(schema.humanitarianCases.status, 'VERIFIED'),
        eq(schema.humanitarianCases.isPublic, true),
        isNull(schema.humanitarianCases.deletedAt),
        isNumericId
          ? eq(schema.humanitarianCases.id, numericId)
          : eq(schema.humanitarianCases.referenceCode, identifier),
      ))
      .limit(1);
    return rows[0] ? { storyId: null, caseId: Number(rows[0].id), campaignId: null } : null;
  }
  if (resourceType === 'CAMPAIGN') {
    const rows = await db.select({ id: schema.campaigns.id })
      .from(schema.campaigns)
      .where(and(
        includeCompletedCampaign ? publicCampaignCondition() : publicActiveCampaignCondition(),
        isNumericId ? eq(schema.campaigns.id, numericId) : eq(schema.campaigns.slug, identifier),
      ))
      .limit(1);
    return rows[0] ? { storyId: null, caseId: null, campaignId: Number(rows[0].id) } : null;
  }
  return null;
}

async function notifyPlatformAdministrators(
  eventType: string,
  title: string,
  reference: string,
  message = `New correspondence received: ${reference}`,
) {
  try {
    const administrators = await db.select({ id: schema.users.id })
      .from(schema.users)
      .where(inArray(schema.users.role, ['PLATFORM_ADMIN', 'SAFETY_ADMIN']));
    await Promise.all(administrators.map((administrator) => createNotification({
      userId: administrator.id,
      eventType,
      title,
      message,
    })));
  } catch {
    // Submission persistence succeeds even if notification delivery is temporarily unavailable.
  }
}

router.get(
  '/public/overview',
  asyncHandler(async (_req, res) => {
    const [caseStats] = await db
      .select({
        verifiedCases: sql<number>`count(*)`,
        peopleSupported: sql<number>`coalesce(sum(${schema.humanitarianCases.affectedCount}), 0)`,
      })
      .from(schema.humanitarianCases)
      .where(
        and(
          eq(schema.humanitarianCases.status, 'VERIFIED'),
          eq(schema.humanitarianCases.isPublic, true),
          isNull(schema.humanitarianCases.deletedAt),
        ),
      );

    const [activeCampStats] = await db
      .select({ count: sql<number>`count(*)` })
      .from(schema.campaigns)
      .where(publicActiveCampaignCondition());

    const [completedCampStats] = await db
      .select({ count: sql<number>`count(*)` })
      .from(schema.campaigns)
      .where(and(
        eq(schema.campaigns.status, 'COMPLETED'),
        publicCampaignCondition(),
      ));

    const [closedCasesStats] = await db
      .select({ count: sql<number>`count(*)` })
      .from(schema.humanitarianCases)
      .where(and(eq(schema.humanitarianCases.status, 'CLOSED'), isNull(schema.humanitarianCases.deletedAt)));

    const featuredStories = await db
      .select({
        id: schema.stories.id,
        slug: schema.stories.slug,
        title: schema.stories.title,
        regionName: schema.stories.regionName,
        excerpt: schema.stories.excerpt,
        coverImageUrl: schema.stories.coverImageUrl,
        coverAltText: schema.stories.coverAltText,
        publishedAt: schema.stories.publishedAt,
        categoryName: schema.storyCategories.name,
        categorySlug: schema.storyCategories.slug,
      })
      .from(schema.stories)
      .innerJoin(schema.storyCategories, eq(schema.stories.categoryId, schema.storyCategories.id))
      .innerJoin(schema.storyConsents, eq(schema.stories.id, schema.storyConsents.storyId))
      .where(publicStorySafeguardingCondition())
      .orderBy(desc(schema.stories.publishedAt))
      .limit(3);

    const featuredCampaignRows = await db
      .select({
        id: schema.campaigns.id,
        slug: schema.campaigns.slug,
        title: schema.campaigns.title,
        category: schema.campaigns.category,
        summary: schema.campaigns.summary,
        targetAmount: schema.campaigns.targetAmount,
        currency: schema.campaigns.currency,
        coverImageUrl: schema.campaigns.coverImageUrl,
        coverAltText: schema.campaigns.coverAltText,
        status: schema.campaigns.status,
        endDate: schema.campaigns.endDate,
      })
      .from(schema.campaigns)
      .where(publicActiveCampaignCondition())
      .orderBy(desc(schema.campaigns.createdAt))
      .limit(3);
    const confirmedTotalsByCampaign = await getCampaignFinanceSummaries(
      featuredCampaignRows.map((campaign) => Number(campaign.id)),
    );
    const featuredCampaigns = featuredCampaignRows.map((campaign) => ({
      ...campaign,
      raisedAmount: confirmedTotalsByCampaign.get(
        `${Number(campaign.id)}:${campaign.currency.toUpperCase()}`,
      )?.confirmedAmount || 0,
    }));

    const [settingsRows, siteContent, heroBackgrounds] = await Promise.all([
      db.select()
        .from(schema.systemSettings)
        .where(and(
          eq(schema.systemSettings.isPublic, true),
          sql`${schema.systemSettings.settingKey} <> 'public_site_content'`,
        )),
      getPublicSiteContent(),
      getPublicHeroBackgrounds(),
    ]);
    const settings = Object.fromEntries(settingsRows.map((s) => [s.settingKey, s.settingValue]));

    res.setHeader('Cache-Control', 'no-store');
    return res.json({
      success: true,
      message: 'Public overview loaded',
      data: {
        statistics: {
          peopleSupported: Number(caseStats?.peopleSupported || 0),
          verifiedCases: Number(caseStats?.verifiedCases || 0),
          activeCampaigns: Number(activeCampStats?.count || 0),
          completedProjects: Number(completedCampStats?.count || 0) + Number(closedCasesStats?.count || 0),
        },
        featuredStories,
        featuredCampaigns,
        settings,
        siteContent,
        heroBackgrounds,
      },
    });
  }),
);

router.get(
  '/meta/taxonomy',
  asyncHandler(async (_req, res) => {
    const [caseCategories, storyCategories, locations, articleCategories] = await Promise.all([
      db.select().from(schema.caseCategories),
      db.select().from(schema.storyCategories),
      db.select().from(schema.communityLocations).where(eq(schema.communityLocations.isActive, true)),
      db.select().from(schema.articleCategories),
    ]);

    return res.json({
      success: true,
      message: 'Taxonomy loaded',
      data: { caseCategories, storyCategories, locations, articleCategories },
    });
  }),
);

router.get(
  '/stories',
  asyncHandler(async (req, res) => {
    const category = String(req.query.category || '').trim();
    const search = sanitizePublicSearch(req.query.q).toLowerCase();
    const page = parsePublicPage(req.query.page, 1, 10000);
    const limit = parsePublicPage(req.query.limit, 12, 50);
    const filters = [publicStorySafeguardingCondition()];
    if (category) filters.push(eq(schema.storyCategories.slug, category));
    if (search) {
      const pattern = `%${search}%`;
      filters.push(or(
        like(schema.stories.title, pattern),
        like(schema.stories.excerpt, pattern),
        like(schema.stories.regionName, pattern),
      )!);
    }
    const visibility = and(...filters);
    const [pageRows, totalRows] = await Promise.all([
      db
      .select({
        id: schema.stories.id,
        slug: schema.stories.slug,
        title: schema.stories.title,
        regionName: schema.stories.regionName,
        excerpt: schema.stories.excerpt,
        coverImageUrl: schema.stories.coverImageUrl,
        coverAltText: schema.stories.coverAltText,
        anonymousPublication: schema.stories.anonymousPublication,
        publishedAt: schema.stories.publishedAt,
        categoryName: schema.storyCategories.name,
        categorySlug: schema.storyCategories.slug,
      })
      .from(schema.stories)
      .innerJoin(schema.storyCategories, eq(schema.stories.categoryId, schema.storyCategories.id))
      .innerJoin(schema.storyConsents, eq(schema.stories.id, schema.storyConsents.storyId))
      .where(visibility)
      .orderBy(desc(schema.stories.publishedAt), desc(schema.stories.id))
      .limit(limit)
      .offset((page - 1) * limit),
      db.select({ total: sql<number>`count(distinct ${schema.stories.id})` })
        .from(schema.stories)
        .innerJoin(schema.storyCategories, eq(schema.stories.categoryId, schema.storyCategories.id))
        .innerJoin(schema.storyConsents, eq(schema.stories.id, schema.storyConsents.storyId))
        .where(visibility),
    ]);
    const total = Number(totalRows[0]?.total || 0);
    const galleryRows = pageRows.length
      ? await db.select({
          storyId: schema.storyMedia.storyId,
          url: schema.storyMedia.url,
          altText: schema.storyMedia.altText,
          caption: schema.storyMedia.caption,
        }).from(schema.storyMedia)
          .where(inArray(schema.storyMedia.storyId, pageRows.map((story) => story.id)))
          .orderBy(asc(schema.storyMedia.position), asc(schema.storyMedia.id))
      : [];
    res.setHeader('Cache-Control', 'no-store');
    return res.json({
      success: true,
      message: 'Published stories',
      data: pageRows.map((story) => ({
        ...story,
        media: galleryRows.filter((item) => item.storyId === story.id),
      })),
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  }),
);

router.get(
  '/stories/:slug',
  asyncHandler(async (req, res) => {
    const slug = String(req.params.slug);
    const rows = await db
      .select({
        id: schema.stories.id,
        slug: schema.stories.slug,
        title: schema.stories.title,
        regionName: schema.stories.regionName,
        excerpt: schema.stories.excerpt,
        body: schema.stories.body,
        coverImageUrl: schema.stories.coverImageUrl,
        coverAltText: schema.stories.coverAltText,
        anonymousPublication: schema.stories.anonymousPublication,
        isMinorSubject: schema.stories.isMinorSubject,
        publishedAt: schema.stories.publishedAt,
        languageCode: schema.stories.languageCode,
        translatedContentJson: schema.stories.translatedContentJson,
        categoryName: schema.storyCategories.name,
        categorySlug: schema.storyCategories.slug,
        authorName: schema.userProfiles.displayName,
        consentMedia: schema.storyConsents.consentMedia,
        consentIdentity: schema.storyConsents.consentIdentity,
      })
      .from(schema.stories)
      .innerJoin(schema.storyCategories, eq(schema.stories.categoryId, schema.storyCategories.id))
      .innerJoin(schema.storyConsents, eq(schema.stories.id, schema.storyConsents.storyId))
      .leftJoin(schema.userProfiles, eq(schema.stories.authorId, schema.userProfiles.userId))
      .where(and(eq(schema.stories.slug, slug), publicStorySafeguardingCondition()))
      .limit(1);

    const story = rows[0];
    if (!story) throw new AppError(404, 'Story not found');
    const media = await db.select({
      url: schema.storyMedia.url,
      altText: schema.storyMedia.altText,
      caption: schema.storyMedia.caption,
    }).from(schema.storyMedia)
      .where(eq(schema.storyMedia.storyId, story.id))
      .orderBy(asc(schema.storyMedia.position), asc(schema.storyMedia.id));

    return res.json({
      success: true,
      message: 'Story loaded',
      data: {
        ...story,
        authorName: story.anonymousPublication || !story.consentIdentity ? 'Community Contributor (Identity Protected)' : story.authorName,
        coverImageUrl: story.consentMedia ? story.coverImageUrl : null,
        media: story.consentMedia ? media : [],
      },
    });
  }),
);

// Public humanitarian cases: NEVER expose privateContactName, privateContactPhone, privateLocationNotes, or internalAdminNotes
router.get(
  '/cases',
  asyncHandler(async (req, res) => {
    const category = String(req.query.category || '').trim();
    const region = String(req.query.region || '').trim();
    const urgency = String(req.query.urgency || '').trim();
    const search = sanitizePublicSearch(req.query.q).toLowerCase();
    const page = parsePublicPage(req.query.page, 1, 10000);
    const limit = parsePublicPage(req.query.limit, 12, 50);
    if (urgency && !['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'].includes(urgency)) {
      throw new AppError(400, 'Invalid public case urgency filter.');
    }
    const filters = [
      eq(schema.humanitarianCases.status, 'VERIFIED'),
      eq(schema.humanitarianCases.isPublic, true),
      isNull(schema.humanitarianCases.deletedAt),
    ];
    if (category) filters.push(eq(schema.caseCategories.slug, category));
    if (region) filters.push(eq(schema.communityLocations.regionName, region));
    if (urgency) filters.push(eq(schema.humanitarianCases.urgencyLevel, urgency));
    if (search) {
      const pattern = `%${search}%`;
      filters.push(or(
        like(schema.humanitarianCases.title, pattern),
        like(schema.humanitarianCases.referenceCode, pattern),
        like(schema.humanitarianCases.publicSummary, pattern),
      )!);
    }
    const visibility = and(...filters);
    const [pageRows, totalRows] = await Promise.all([
      db
      .select({
        id: schema.humanitarianCases.id,
        referenceCode: schema.humanitarianCases.referenceCode,
        title: schema.humanitarianCases.title,
        publicSummary: schema.humanitarianCases.publicSummary,
        assistanceNeeded: schema.humanitarianCases.assistanceNeeded,
        affectedCount: schema.humanitarianCases.affectedCount,
        urgencyLevel: schema.humanitarianCases.urgencyLevel,
        estimatedCostUsd: schema.humanitarianCases.estimatedCostUsd,
        status: schema.humanitarianCases.status,
        verifiedAt: schema.humanitarianCases.verifiedAt,
        categoryName: schema.caseCategories.name,
        categorySlug: schema.caseCategories.slug,
        regionName: schema.communityLocations.regionName,
        country: schema.communityLocations.country,
      })
      .from(schema.humanitarianCases)
      .innerJoin(schema.caseCategories, eq(schema.humanitarianCases.categoryId, schema.caseCategories.id))
      .innerJoin(schema.communityLocations, eq(schema.humanitarianCases.locationId, schema.communityLocations.id))
      .where(visibility)
      .orderBy(desc(schema.humanitarianCases.verifiedAt), desc(schema.humanitarianCases.id))
      .limit(limit)
      .offset((page - 1) * limit),
      db.select({ total: sql<number>`count(*)` })
      .from(schema.humanitarianCases)
      .innerJoin(schema.caseCategories, eq(schema.humanitarianCases.categoryId, schema.caseCategories.id))
      .innerJoin(schema.communityLocations, eq(schema.humanitarianCases.locationId, schema.communityLocations.id))
      .where(visibility),
    ]);
    const total = Number(totalRows[0]?.total || 0);

    res.setHeader('Cache-Control', 'no-store');
    return res.json({
      success: true,
      message: 'Verified public cases',
      data: pageRows,
      meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    });
  }),
);

router.get(
  '/cases/:reference',
  asyncHandler(async (req, res) => {
    const reference = String(req.params.reference);
    const rows = await db
      .select({
        id: schema.humanitarianCases.id,
        referenceCode: schema.humanitarianCases.referenceCode,
        title: schema.humanitarianCases.title,
        publicSummary: schema.humanitarianCases.publicSummary,
        assistanceNeeded: schema.humanitarianCases.assistanceNeeded,
        affectedCount: schema.humanitarianCases.affectedCount,
        urgencyLevel: schema.humanitarianCases.urgencyLevel,
        estimatedCostUsd: schema.humanitarianCases.estimatedCostUsd,
        status: schema.humanitarianCases.status,
        isChildRelated: schema.humanitarianCases.isChildRelated,
        verifiedAt: schema.humanitarianCases.verifiedAt,
        categoryName: schema.caseCategories.name,
        categorySlug: schema.caseCategories.slug,
        regionName: schema.communityLocations.regionName,
        country: schema.communityLocations.country,
      })
      .from(schema.humanitarianCases)
      .innerJoin(schema.caseCategories, eq(schema.humanitarianCases.categoryId, schema.caseCategories.id))
      .innerJoin(schema.communityLocations, eq(schema.humanitarianCases.locationId, schema.communityLocations.id))
      .where(
        and(
          eq(schema.humanitarianCases.referenceCode, reference),
          eq(schema.humanitarianCases.status, 'VERIFIED'),
          eq(schema.humanitarianCases.isPublic, true),
          isNull(schema.humanitarianCases.deletedAt),
        ),
      )
      .limit(1);

    const item = rows[0];
    if (!item) throw new AppError(404, 'Verified humanitarian case not found');

    const [distStats] = await db
      .select({ totalDistributed: sql<number>`coalesce(sum(${schema.assistanceDistributions.amountUsd}), 0)` })
      .from(schema.assistanceDistributions)
      .where(eq(schema.assistanceDistributions.caseId, item.id));

    const [[donationStats], [refundStats]] = await Promise.all([
      db.select({ totalDonated: sql<number>`coalesce(sum(${schema.donations.amount}), 0)` })
        .from(schema.donations)
        .where(and(
          eq(schema.donations.caseId, item.id),
          eq(schema.donations.currency, 'USD'),
          verifiedSuccessfulDonationCondition(),
        )),
      db.select({ totalRefunded: sql<number>`coalesce(sum(${schema.refunds.amount}), 0)` })
        .from(schema.refunds)
        .innerJoin(schema.donations, eq(schema.refunds.donationId, schema.donations.id))
        .where(and(
          eq(schema.donations.caseId, item.id),
          eq(schema.refunds.currency, 'USD'),
          eq(schema.refunds.status, 'COMPLETED'),
          verifiedSuccessfulDonationCondition(),
        )),
    ]);

    res.setHeader('Cache-Control', 'no-store');
    return res.json({
      success: true,
      message: 'Verified case loaded',
      data: {
        ...item,
        confirmedDonationsUsd: Math.max(
          0,
          Number(donationStats?.totalDonated || 0) - Number(refundStats?.totalRefunded || 0),
        ),
        distributedAssistanceUsd: Number(distStats?.totalDistributed || 0),
      },
    });
  }),
);

router.get(
  '/campaigns',
  asyncHandler(async (req, res) => {
    const status = String(req.query.status || '').trim();
    const search = sanitizePublicSearch(req.query.q).toLowerCase();
    const page = parsePublicPage(req.query.page, 1, 10000);
    const limit = parsePublicPage(req.query.limit, 12, 50);
    if (status && !['ACTIVE', 'COMPLETED'].includes(status)) {
      throw new AppError(400, 'Invalid public campaign status filter.');
    }
    const filters = [publicCampaignCondition()];
    if (status) filters.push(eq(schema.campaigns.status, status));
    if (search) {
      const pattern = `%${search}%`;
      filters.push(or(
        like(schema.campaigns.title, pattern),
        like(schema.campaigns.summary, pattern),
      )!);
    }
    const visibility = and(...filters);
    const [pageRows, totalRows] = await Promise.all([
      db
      .select({
        id: schema.campaigns.id,
        slug: schema.campaigns.slug,
        title: schema.campaigns.title,
        category: schema.campaigns.category,
        summary: schema.campaigns.summary,
        description: schema.campaigns.description,
        objectives: schema.campaigns.objectives,
        targetAmount: schema.campaigns.targetAmount,
        currency: schema.campaigns.currency,
        coverImageUrl: schema.campaigns.coverImageUrl,
        coverAltText: schema.campaigns.coverAltText,
        galleryJson: schema.campaigns.galleryJson,
        beneficiaryTarget: schema.campaigns.beneficiaryTarget,
        expectedImpact: schema.campaigns.expectedImpact,
        location: schema.campaigns.location,
        status: schema.campaigns.status,
        startDate: schema.campaigns.startDate,
        endDate: schema.campaigns.endDate,
        publicationAt: schema.campaigns.publicationAt,
        timezone: schema.campaigns.timezone,
      })
      .from(schema.campaigns)
      .where(visibility)
      .orderBy(desc(schema.campaigns.createdAt), desc(schema.campaigns.id))
      .limit(limit)
      .offset((page - 1) * limit),
      db.select({ total: sql<number>`count(*)` })
        .from(schema.campaigns)
        .where(visibility),
    ]);
    const total = Number(totalRows[0]?.total || 0);
    const confirmedTotalsByCampaign = await getCampaignFinanceSummaries(
      pageRows.map((campaign) => Number(campaign.id)),
    );
    const publicCampaigns = pageRows.map((campaign) => ({
      id: campaign.id,
      slug: campaign.slug,
      title: campaign.title,
      category: campaign.category,
      summary: campaign.summary,
      description: campaign.description,
      objectives: campaign.objectives,
      targetAmount: campaign.targetAmount,
      currency: campaign.currency,
      coverImageUrl: campaign.coverImageUrl,
      coverAltText: campaign.coverAltText,
      gallery: campaign.galleryJson ? JSON.parse(campaign.galleryJson) : [],
      beneficiaryTarget: campaign.beneficiaryTarget,
      expectedImpact: campaign.expectedImpact,
      location: campaign.location,
      status: campaign.status,
      startDate: campaign.startDate,
      endDate: campaign.endDate,
      publicationAt: campaign.publicationAt,
      timezone: campaign.timezone,
      raisedAmount: confirmedTotalsByCampaign.get(
        `${Number(campaign.id)}:${campaign.currency.toUpperCase()}`,
      )?.confirmedAmount || 0,
    }));

    res.setHeader('Cache-Control', 'no-store');
    return res.json({
      success: true,
      message: 'Campaigns loaded',
      data: publicCampaigns,
      meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    });
  }),
);

router.get(
  '/campaigns/:slug',
  asyncHandler(async (req, res) => {
    const slug = String(req.params.slug);
    const rows = await db
      .select({
        id: schema.campaigns.id,
        slug: schema.campaigns.slug,
        title: schema.campaigns.title,
        category: schema.campaigns.category,
        summary: schema.campaigns.summary,
        description: schema.campaigns.description,
        objectives: schema.campaigns.objectives,
        targetAmount: schema.campaigns.targetAmount,
        currency: schema.campaigns.currency,
        coverImageUrl: schema.campaigns.coverImageUrl,
        coverAltText: schema.campaigns.coverAltText,
        galleryJson: schema.campaigns.galleryJson,
        beneficiaryTarget: schema.campaigns.beneficiaryTarget,
        expectedImpact: schema.campaigns.expectedImpact,
        location: schema.campaigns.location,
        status: schema.campaigns.status,
        startDate: schema.campaigns.startDate,
        endDate: schema.campaigns.endDate,
        publicationAt: schema.campaigns.publicationAt,
        timezone: schema.campaigns.timezone,
      })
      .from(schema.campaigns)
      .where(and(eq(schema.campaigns.slug, slug), publicCampaignCondition()))
      .limit(1);
    const campaign = rows[0];
    if (!campaign || !['ACTIVE', 'COMPLETED'].includes(campaign.status)) {
      throw new AppError(404, 'Campaign not found');
    }
    const confirmedTotalsByCampaign = await getCampaignFinanceSummaries([Number(campaign.id)]);

    const linkedCases = await db
      .select({
        referenceCode: schema.humanitarianCases.referenceCode,
        title: schema.humanitarianCases.title,
        affectedCount: schema.humanitarianCases.affectedCount,
        urgencyLevel: schema.humanitarianCases.urgencyLevel,
        regionName: schema.communityLocations.regionName,
      })
      .from(schema.campaignCases)
      .innerJoin(schema.humanitarianCases, eq(schema.campaignCases.caseId, schema.humanitarianCases.id))
      .innerJoin(schema.communityLocations, eq(schema.humanitarianCases.locationId, schema.communityLocations.id))
      .where(
        and(
          eq(schema.campaignCases.campaignId, campaign.id),
          eq(schema.humanitarianCases.status, 'VERIFIED'),
          eq(schema.humanitarianCases.isPublic, true),
          isNull(schema.humanitarianCases.deletedAt),
        ),
      );

    res.setHeader('Cache-Control', 'no-store');
    return res.json({
      success: true,
      message: 'Campaign loaded',
      data: {
        id: campaign.id,
        slug: campaign.slug,
        title: campaign.title,
        category: campaign.category,
        summary: campaign.summary,
        description: campaign.description,
        objectives: campaign.objectives,
        targetAmount: campaign.targetAmount,
        currency: campaign.currency,
        coverImageUrl: campaign.coverImageUrl,
        coverAltText: campaign.coverAltText,
        gallery: campaign.galleryJson ? JSON.parse(campaign.galleryJson) : [],
        beneficiaryTarget: campaign.beneficiaryTarget,
        expectedImpact: campaign.expectedImpact,
        location: campaign.location,
        status: campaign.status,
        startDate: campaign.startDate,
        endDate: campaign.endDate,
        publicationAt: campaign.publicationAt,
        timezone: campaign.timezone,
        raisedAmount: confirmedTotalsByCampaign.get(
          `${Number(campaign.id)}:${campaign.currency.toUpperCase()}`,
        )?.confirmedAmount || 0,
        linkedCases,
      },
    });
  }),
);

router.get(
  '/articles',
  asyncHandler(async (_req, res) => {
    const rows = await db
      .select({
        id: schema.articles.id,
        slug: schema.articles.slug,
        title: schema.articles.title,
        summary: schema.articles.summary,
        coverImageUrl: schema.articles.coverImageUrl,
        publishedAt: schema.articles.publishedAt,
        categoryName: schema.articleCategories.name,
        categorySlug: schema.articleCategories.slug,
      })
      .from(schema.articles)
      .innerJoin(schema.articleCategories, eq(schema.articles.categoryId, schema.articleCategories.id))
      .where(eq(schema.articles.status, 'PUBLISHED'))
      .orderBy(desc(schema.articles.publishedAt));

    return res.json({ success: true, message: 'Articles loaded', data: rows });
  }),
);

router.get(
  '/articles/:slug',
  asyncHandler(async (req, res) => {
    const rows = await db
      .select({
        id: schema.articles.id,
        slug: schema.articles.slug,
        title: schema.articles.title,
        summary: schema.articles.summary,
        body: schema.articles.body,
        coverImageUrl: schema.articles.coverImageUrl,
        publishedAt: schema.articles.publishedAt,
        categoryName: schema.articleCategories.name,
      })
      .from(schema.articles)
      .innerJoin(schema.articleCategories, eq(schema.articles.categoryId, schema.articleCategories.id))
      .where(and(eq(schema.articles.slug, String(req.params.slug)), eq(schema.articles.status, 'PUBLISHED')))
      .limit(1);

    if (!rows[0]) throw new AppError(404, 'Article not found');
    return res.json({ success: true, message: 'Article loaded', data: rows[0] });
  }),
);

const impactHandler = asyncHandler(async (req, res) => {
  const period = String(req.query.period || '12m');
  if (!['30d', '90d', '12m', 'all'].includes(period)) {
    throw new AppError(400, 'Unsupported reporting period');
  }
  const data = await getImpactSummary(period as ImpactReportingPeriod);
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=15, stale-while-revalidate=30');
  return res.json({
    success: true,
    message: data.reportingStatus === 'EMPTY'
      ? 'No verified public impact records are currently available'
      : 'Impact summary loaded',
    data,
  });
});

router.get('/impact', impactHandler);
router.get('/public/impact/summary', impactHandler);

router.post(
  '/public/support-contributions',
  publicSupportLimiter,
  supportEvidenceUpload.single('paymentEvidence'),
  asyncHandler(async (req, res) => {
    const parsed = publicSupportContributionSchema.parse(req.body);
    if (parsed.contributionType === 'IN_KIND' && req.file) {
      throw new AppError(400, 'Payment evidence may only be attached to a monetary transfer.');
    }

    let target: { storyId: number | null; caseId: number | null; campaignId: number | null } = {
      storyId: null,
      caseId: null,
      campaignId: null,
    };
    if (parsed.targetType !== 'GENERAL') {
      const resolved = await resolvePublicTarget(parsed.targetType, parsed.targetIdentifier || '');
      if (!resolved) throw new AppError(404, 'The selected public story, case, or active campaign is unavailable.');
      target = resolved;
    }

    const submissionKey = String(req.header('Idempotency-Key') || '').trim().slice(0, 128) || null;
    if (submissionKey) {
      const existing = await db.select({ referenceCode: schema.supportContributions.referenceCode })
        .from(schema.supportContributions)
        .where(eq(schema.supportContributions.submissionKey, submissionKey))
        .limit(1);
      if (existing[0]) {
        return res.status(201).json({
          success: true,
          message: 'Your support offer has already been received.',
          data: { reference: existing[0].referenceCode, duplicate: true },
        });
      }
    }

    if (parsed.contributionType === 'MONETARY') {
      const duplicateReference = await db.select({ id: schema.supportContributions.id })
        .from(schema.supportContributions)
        .where(and(
          eq(schema.supportContributions.paymentProvider, parsed.paymentProvider),
          eq(schema.supportContributions.paymentReference, parsed.paymentReference),
        ))
        .limit(1);
      if (duplicateReference[0]) {
        throw new AppError(409, 'This payment reference has already been submitted for review.');
      }
      if (req.file && !hasValidMagicSignature(req.file.buffer, req.file.mimetype)) {
        throw new AppError(400, 'The uploaded evidence file does not match its declared file type.');
      }
    }

    const referenceCode = generateReferenceCode('SUP');
    const timestamp = nowUtc();
    const evidenceFilename = req.file
      ? `${crypto.randomUUID()}${path.extname(req.file.originalname).toLowerCase()}`
      : null;
    const evidencePath = evidenceFilename ? path.join(env.privateStorageDir, evidenceFilename) : null;
    if (req.file && evidencePath) {
      await fs.mkdir(env.privateStorageDir, { recursive: true });
      await fs.writeFile(evidencePath, req.file.buffer, { flag: 'wx', mode: 0o600 });
    }

    try {
      await db.transaction(async (tx) => {
        await tx.insert(schema.supportContributions).values({
          referenceCode,
          targetType: parsed.targetType,
          ...target,
          contributionType: parsed.contributionType,
          itemType: parsed.contributionType === 'IN_KIND' ? parsed.itemType : null,
          donorName: parsed.donorName,
          donorEmail: parsed.donorEmail,
          donorPhone: parsed.donorPhone || null,
          isAnonymous: parsed.isAnonymous,
          message: parsed.message || null,
          amount: parsed.contributionType === 'MONETARY' ? parsed.amount : null,
          currency: parsed.contributionType === 'MONETARY' ? parsed.currency : null,
          paymentMethod: parsed.contributionType === 'MONETARY' ? parsed.paymentMethod : null,
          paymentProvider: parsed.contributionType === 'MONETARY' ? parsed.paymentProvider : null,
          paymentReference: parsed.contributionType === 'MONETARY' ? parsed.paymentReference : null,
          paymentDate: parsed.contributionType === 'MONETARY'
            ? toDatabaseTimestamp(new Date(`${parsed.paymentDate}T00:00:00.000Z`))
            : null,
          evidenceFilename,
          evidenceMimeType: req.file?.mimetype || null,
          evidenceSizeBytes: req.file?.size || null,
          itemDescription: parsed.contributionType === 'IN_KIND' ? parsed.itemDescription : null,
          quantity: parsed.contributionType === 'IN_KIND' ? parsed.quantity : null,
          estimatedValue: parsed.contributionType === 'IN_KIND' ? parsed.estimatedValue ?? null : null,
          estimatedValueCurrency: parsed.contributionType === 'IN_KIND'
            ? parsed.estimatedValueCurrency || null
            : null,
          deliveryMethod: parsed.contributionType === 'IN_KIND' ? parsed.deliveryMethod || null : null,
          expectedDeliveryDate: parsed.contributionType === 'IN_KIND' && parsed.expectedDeliveryDate
            ? toDatabaseTimestamp(new Date(`${parsed.expectedDeliveryDate}T00:00:00.000Z`))
            : null,
          status: 'SUBMITTED',
          donationReference: parsed.contributionType === 'MONETARY' ? referenceCode : null,
          submissionKey,
          createdAt: timestamp,
          updatedAt: timestamp,
        });

        if (parsed.contributionType === 'MONETARY') {
          await tx.insert(schema.donations).values({
            donationReference: referenceCode,
            campaignId: target.campaignId,
            caseId: target.caseId,
            amount: parsed.amount,
            currency: parsed.currency,
            donorName: parsed.donorName,
            donorEmail: parsed.donorEmail,
            isAnonymous: parsed.isAnonymous,
            dedicationNote: parsed.message || null,
            status: 'PENDING_VERIFICATION',
            paymentChannel: 'EXTERNAL_TRANSFER',
            confirmedAt: null,
            createdAt: timestamp,
          });
        }
      });
    } catch (error) {
      if (evidencePath) {
        try {
          await fs.unlink(evidencePath);
        } catch (cleanupError) {
          if ((cleanupError as NodeJS.ErrnoException).code !== 'ENOENT') {
            throw new AggregateError([error, cleanupError], 'Support submission failed and private evidence could not be removed.');
          }
        }
      }
      const errorCode = typeof error === 'object' && error !== null && 'code' in error
        ? String(error.code)
        : '';
      if (['ER_DUP_ENTRY', 'SQLITE_CONSTRAINT_UNIQUE', 'ERR_SQLITE_CONSTRAINT_UNIQUE'].includes(errorCode)) {
        throw new AppError(409, 'This payment reference or submission has already been received.');
      }
      throw error;
    }

    await notifyPlatformAdministrators(
      'COMMUNITY_SUPPORT_SUBMITTED',
      'New community support submission',
      referenceCode,
      `A support offer is awaiting review: ${referenceCode}`,
    );
    return res.status(201).json({
      success: true,
      message: 'Support offer received. It has not been verified or marked as received.',
      data: { reference: referenceCode, status: 'SUBMITTED' },
    });
  }),
);

router.get(
  '/public/support-contributions/:reference/status',
  publicCommentReadLimiter,
  asyncHandler(async (req, res) => {
    const reference = String(req.params.reference || '').trim();
    if (!reference || reference.length > 40) throw new AppError(404, 'Support reference not found.');
    const rows = await db.select({
      referenceCode: schema.supportContributions.referenceCode,
      status: schema.supportContributions.status,
      contributionType: schema.supportContributions.contributionType,
      updatedAt: schema.supportContributions.updatedAt,
    }).from(schema.supportContributions)
      .where(eq(schema.supportContributions.referenceCode, reference))
      .limit(1);
    if (!rows[0]) throw new AppError(404, 'Support reference not found.');
    res.setHeader('Cache-Control', 'private, no-store');
    return res.json({ success: true, message: 'Support status loaded.', data: rows[0] });
  }),
);

router.get(
  '/public/comments/:resourceType/:resourceIdentifier',
  publicCommentReadLimiter,
  asyncHandler(async (req, res) => {
    const resourceType = String(req.params.resourceType || '').toUpperCase();
    const resource = await resolvePublicTarget(resourceType, String(req.params.resourceIdentifier || ''), true);
    if (!resource) throw new AppError(404, 'The selected public story, case, or campaign is unavailable.');
    const targetCondition = resource.storyId
      ? eq(schema.communityComments.storyId, resource.storyId)
      : resource.caseId
        ? eq(schema.communityComments.caseId, resource.caseId)
        : eq(schema.communityComments.campaignId, resource.campaignId!);
    const rows = await db.select({
      id: schema.communityComments.id,
      authorName: schema.communityComments.authorName,
      isAnonymous: schema.communityComments.isAnonymous,
      commentBody: schema.communityComments.commentBody,
      createdAt: schema.communityComments.createdAt,
    }).from(schema.communityComments)
      .where(and(eq(schema.communityComments.status, 'APPROVED'), targetCondition))
      .orderBy(desc(schema.communityComments.createdAt))
      .limit(50);
    res.setHeader('Cache-Control', 'no-store');
    return res.json({
      success: true,
      message: 'Approved community comments loaded.',
      data: rows.map((row) => ({
        ...row,
        authorName: row.isAnonymous ? 'Anonymous supporter' : row.authorName,
      })),
    });
  }),
);

router.post(
  '/public/comments',
  publicCommentLimiter,
  asyncHandler(async (req, res) => {
    const parsed = publicCommunityCommentSchema.parse(req.body);
    const resource = await resolvePublicTarget(parsed.resourceType, parsed.resourceIdentifier, true);
    if (!resource) throw new AppError(404, 'The selected public story, case, or campaign is unavailable.');

    const submissionKey = String(req.header('Idempotency-Key') || '').trim().slice(0, 128) || null;
    if (submissionKey) {
      const existing = await db.select({ id: schema.communityComments.id })
        .from(schema.communityComments)
        .where(eq(schema.communityComments.submissionKey, submissionKey))
        .limit(1);
      if (existing[0]) {
        return res.status(201).json({
          success: true,
          message: 'Your comment has already been submitted for moderation.',
          data: { status: 'PENDING', duplicate: true },
        });
      }
    }
    await db.insert(schema.communityComments).values({
      resourceType: parsed.resourceType,
      ...resource,
      authorName: parsed.authorName,
      authorEmail: parsed.authorEmail,
      isAnonymous: parsed.isAnonymous,
      commentBody: parsed.commentBody,
      status: 'PENDING',
      submissionKey,
      createdAt: nowUtc(),
      updatedAt: nowUtc(),
    });
    await notifyPlatformAdministrators(
      'COMMUNITY_COMMENT_PENDING',
      'New community comment pending review',
      String(parsed.resourceType),
      `A public comment is awaiting safeguarding review for ${parsed.resourceType.toLowerCase()} ${parsed.resourceIdentifier}.`,
    );
    return res.status(201).json({
      success: true,
      message: 'Thank you. Your comment has been submitted for safeguarding review.',
      data: { status: 'PENDING' },
    });
  }),
);

router.post(
  '/public/volunteers',
  asyncHandler(async (req, res) => {
    const parsed = volunteerApplicationSchema.parse(req.body);
    const ts = nowUtc();
    const submissionKey = String(req.header('Idempotency-Key') || '').trim().slice(0, 128) || null;
    if (submissionKey) {
      const existing = await db.select({ referenceCode: schema.volunteerApplications.referenceCode })
        .from(schema.volunteerApplications)
        .where(eq(schema.volunteerApplications.submissionKey, submissionKey))
        .limit(1);
      if (existing[0]?.referenceCode) {
        return res.status(201).json({
          success: true,
          message: 'Volunteer application received.',
          data: { reference: existing[0].referenceCode, duplicate: true },
        });
      }
    }
    const referenceCode = generateReferenceCode('VOL');
    await db.insert(schema.volunteerApplications).values({
      fullName: parsed.fullName,
      email: parsed.email,
      phone: parsed.phone,
      region: parsed.region,
      skills: parsed.skills,
      availability: parsed.availability,
      motivation: parsed.motivation,
      country: parsed.country || null,
      areasOfInterest: parsed.areasOfInterest || null,
      experience: parsed.experience || null,
      consent: parsed.consent ?? false,
      status: 'PENDING',
      priority: 'NORMAL',
      referenceCode,
      submissionKey,
      receivedAt: ts,
      lastUpdatedAt: ts,
      createdAt: ts,
    });
    await notifyPlatformAdministrators('COMMUNICATION_VOLUNTEER', 'New volunteer application', referenceCode);
    return res.status(201).json({
      success: true,
      message: 'Volunteer application received for humanitarian coordinator review.',
      data: { reference: referenceCode },
    });
  }),
);

router.post(
  '/public/partnerships',
  asyncHandler(async (req, res) => {
    const parsed = partnershipEnquirySchema.parse(req.body);
    const ts = nowUtc();
    const submissionKey = String(req.header('Idempotency-Key') || '').trim().slice(0, 128) || null;
    if (submissionKey) {
      const existing = await db.select({ referenceCode: schema.partnershipEnquiries.referenceCode })
        .from(schema.partnershipEnquiries)
        .where(eq(schema.partnershipEnquiries.submissionKey, submissionKey))
        .limit(1);
      if (existing[0]?.referenceCode) {
        return res.status(201).json({
          success: true,
          message: 'Partnership enquiry logged.',
          data: { reference: existing[0].referenceCode, duplicate: true },
        });
      }
    }
    const referenceCode = generateReferenceCode('PART');
    await db.insert(schema.partnershipEnquiries).values({
      organizationName: parsed.organizationName,
      contactName: parsed.contactName,
      email: parsed.email,
      phone: parsed.phone || null,
      country: parsed.country || null,
      organizationType: parsed.organizationType,
      region: parsed.region,
      proposalSummary: parsed.proposalSummary,
      partnershipCategory: parsed.partnershipCategory || null,
      expectedContribution: parsed.expectedContribution || null,
      status: 'PENDING',
      priority: 'NORMAL',
      referenceCode,
      submissionKey,
      receivedAt: ts,
      lastUpdatedAt: ts,
      createdAt: ts,
    });
    await notifyPlatformAdministrators('COMMUNICATION_PARTNERSHIP', 'New partnership proposal', referenceCode);
    return res.status(201).json({
      success: true,
      message: 'Partnership enquiry logged. Our governance desk will respond via official channels.',
      data: { reference: referenceCode },
    });
  }),
);

router.post(
  '/public/contact',
  asyncHandler(async (req, res) => {
    const parsed = contactMessageSchema.parse(req.body);
    const ts = nowUtc();
    const submissionKey = String(req.header('Idempotency-Key') || '').trim().slice(0, 128) || null;
    if (submissionKey) {
      const existing = await db.select({ referenceCode: schema.contactMessages.referenceCode })
        .from(schema.contactMessages)
        .where(eq(schema.contactMessages.submissionKey, submissionKey))
        .limit(1);
      if (existing[0]?.referenceCode) {
        return res.status(201).json({
          success: true,
          message: 'Message received.',
          data: { reference: existing[0].referenceCode, duplicate: true },
        });
      }
    }
    const referenceCode = generateReferenceCode('CTR');
    await db.insert(schema.contactMessages).values({
      name: parsed.name,
      email: parsed.email,
      phone: parsed.phone || null,
      subject: parsed.subject,
      message: parsed.message,
      status: 'NEW',
      category: parsed.category || 'GENERAL_CONTACT',
      priority: 'NORMAL',
      referenceCode,
      submissionKey,
      receivedAt: ts,
      lastUpdatedAt: ts,
      createdAt: ts,
    });
    await notifyPlatformAdministrators('COMMUNICATION_CONTACT', 'New contact inquiry', referenceCode);
    return res.status(201).json({
      success: true,
      message: 'Message received. Thank you for reaching out to HumanityBridge SS.',
      data: { reference: referenceCode },
    });
  }),
);

router.post(
  '/public/safeguarding',
  asyncHandler(async (req, res) => {
    const parsed = safeguardingReportSchema.parse(req.body);
    await db.insert(schema.safeguardingReports).values({
      subjectType: parsed.subjectType,
      referenceCode: parsed.referenceCode || null,
      severity: parsed.severity,
      description: parsed.description,
      reporterEmail: parsed.reporterEmail || null,
      status: 'OPEN',
      createdAt: nowUtc(),
    });
    return res.status(201).json({
      success: true,
      message: 'Safeguarding concern recorded for restricted administrative review.',
      data: null,
    });
  }),
);

export default router;
