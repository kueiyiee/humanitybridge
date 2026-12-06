import { eq, like, max } from 'drizzle-orm';
import { allocateDocumentSequence, db, nowUtc, schema } from '../database/index';
import type { AuthenticatedRequest } from '../middleware/auth';

// Persistence operations for the CMS content aggregate.
export async function nextCmsReference() {
  const year = new Date().getUTCFullYear();
  const rows = await db.select({ reference: schema.cmsContent.publicationReference }).from(schema.cmsContent)
    .where(like(schema.cmsContent.publicationReference, `HBS-${year}-%`));
  const maximum = rows.reduce((result, row) => {
    const match = row.reference?.match(new RegExp(`^HBS-${year}-(\\d+)$`));
    const value = match ? Number(match[1]) : 0;
    return Number.isSafeInteger(value) ? Math.max(result, value) : result;
  }, 0);
  const sequence = await allocateDocumentSequence('HBS', year, maximum + 1);
  return `HBS-${year}-${String(sequence).padStart(6, '0')}`;
}
export async function saveContentVersion(req: AuthenticatedRequest, existing: typeof schema.cmsContent.$inferSelect) {
  const [version] = await db.select({ maximum: max(schema.cmsContentVersions.versionNumber) })
    .from(schema.cmsContentVersions).where(eq(schema.cmsContentVersions.contentId, existing.id));
  const snapshot = Object.fromEntries(Object.entries(existing).filter(([key]) => key !== 'id'));
  await db.insert(schema.cmsContentVersions).values({
    contentId: existing.id,
    versionNumber: Number(version?.maximum || 0) + 1,
    snapshotJson: JSON.stringify(snapshot),
    changedBy: req.user!.id,
    createdAt: nowUtc(),
  });
}
