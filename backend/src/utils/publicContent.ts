import { and, eq, gte, isNull, lte, or } from 'drizzle-orm';
import { nowUtc, schema } from '../database/index';
import { AppError } from '../middleware/errorHandler';

export function publicActiveCampaignCondition() {
  const now = nowUtc();
  return and(
    eq(schema.campaigns.status, 'ACTIVE'),
    isNull(schema.campaigns.deletedAt),
    lte(schema.campaigns.startDate, now),
    gte(schema.campaigns.endDate, now),
    or(
      isNull(schema.campaigns.publicationAt),
      lte(schema.campaigns.publicationAt, now),
    ),
  );
}

export function publicCampaignCondition() {
  const now = nowUtc();
  return or(
    publicActiveCampaignCondition(),
    and(
      eq(schema.campaigns.status, 'COMPLETED'),
      isNull(schema.campaigns.deletedAt),
      or(
        isNull(schema.campaigns.publicationAt),
        lte(schema.campaigns.publicationAt, now),
      ),
    ),
  );
}

export function sanitizePublicSearch(value: unknown): string {
  const search = String(value || '').trim();
  if (search.length > 120) throw new AppError(400, 'Public search terms must not exceed 120 characters.');
  return search.replace(/[%_]/g, '');
}

export function parsePublicPage(value: unknown, fallback: number, max: number): number {
  if (value === undefined || value === null || value === '') return fallback;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > max) {
    throw new AppError(400, 'Invalid public pagination parameter.');
  }
  return parsed;
}
