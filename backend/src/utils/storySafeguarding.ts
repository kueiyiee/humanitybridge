import { and, eq, exists, gt, isNotNull, isNull, notExists, or, sql } from 'drizzle-orm';
import { db, nowUtc, schema } from '../database/index';

type StorySafeguardingState = {
  isMinorSubject: boolean;
  anonymousPublication: boolean;
  coverImageUrl: string | null;
};

type ConsentSafeguardingState = {
  consentStory: boolean;
  consentMedia: boolean;
  consentIdentity: boolean;
  guardianConsentRecorded: boolean;
  consentReference: string | null;
  consentEvidenceMediaId: number | null;
  consentVerifiedBy: number | null;
  consentVerifiedAt: Date | string | null;
  consentExpiresAt: Date | string | null;
  withdrawnAt: Date | string | null;
  identityTextReviewed: boolean;
  identityMediaReviewed: boolean;
  identityDetailsReviewed: boolean;
  identityProtectionReviewedBy: number | null;
  identityProtectionReviewedAt: Date | string | null;
};

export function getStoryPublicationBlockers(
  story: StorySafeguardingState,
  consent: ConsentSafeguardingState | undefined,
  hasGalleryMedia: boolean,
  now = Date.now(),
): string[] {
  const blockers: string[] = [];
  if (!consent || !consent.consentStory || consent.withdrawnAt) blockers.push('Active story consent is missing or withdrawn.');
  if (!consent?.consentReference?.trim()) blockers.push('A consent documentation reference is required.');
  if (!consent?.consentEvidenceMediaId) blockers.push('Private consent evidence must be attached.');
  if (!consent?.consentVerifiedBy || !consent.consentVerifiedAt) blockers.push('Consent must be independently verified.');
  if (consent?.consentExpiresAt && new Date(consent.consentExpiresAt).getTime() <= now) {
    blockers.push('Consent has expired.');
  }
  if (story.isMinorSubject && !consent?.guardianConsentRecorded) blockers.push('Guardian consent is required for a minor.');
  if ((story.coverImageUrl || hasGalleryMedia) && !consent?.consentMedia) blockers.push('Media consent is required for attached images.');
  if (!story.anonymousPublication && !consent?.consentIdentity) blockers.push('Identity consent is required for named publication.');
  if (!consent?.identityTextReviewed || !consent.identityMediaReviewed || !consent.identityDetailsReviewed ||
    !consent.identityProtectionReviewedBy || !consent.identityProtectionReviewedAt) {
    blockers.push('Text, images, and identifying details must pass identity-protection review.');
  }
  return blockers;
}

export function publicStorySafeguardingCondition() {
  const consent = schema.storyConsents;
  const story = schema.stories;
  return and(
    eq(story.status, 'PUBLISHED'),
    isNull(story.deletedAt),
    eq(consent.consentStory, true),
    isNull(consent.withdrawnAt),
    isNotNull(consent.consentReference),
    sql`length(trim(${consent.consentReference})) > 0`,
    isNotNull(consent.consentEvidenceMediaId),
    isNotNull(consent.consentVerifiedBy),
    isNotNull(consent.consentVerifiedAt),
    or(isNull(consent.consentExpiresAt), gt(consent.consentExpiresAt, nowUtc())),
    exists(db.select({ value: sql<number>`1` }).from(schema.mediaFiles).where(and(
      eq(schema.mediaFiles.id, consent.consentEvidenceMediaId),
      eq(schema.mediaFiles.storageScope, 'PRIVATE_STORY_CONSENT'),
    ))),
    or(
      eq(consent.consentMedia, true),
      and(
        isNull(story.coverImageUrl),
        notExists(db.select({ value: sql<number>`1` }).from(schema.storyMedia)
          .where(eq(schema.storyMedia.storyId, story.id))),
      ),
    ),
    or(eq(story.isMinorSubject, false), eq(consent.guardianConsentRecorded, true)),
    or(eq(story.anonymousPublication, true), eq(consent.consentIdentity, true)),
    eq(consent.identityTextReviewed, true),
    eq(consent.identityMediaReviewed, true),
    eq(consent.identityDetailsReviewed, true),
    isNotNull(consent.identityProtectionReviewedBy),
    isNotNull(consent.identityProtectionReviewedAt),
  );
}
