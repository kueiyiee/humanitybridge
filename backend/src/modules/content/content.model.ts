import crypto from 'node:crypto';
import { and, eq, gt, isNull, like, lte, max, or } from 'drizzle-orm';
import { z } from 'zod';
import { CMS_CONTENT_STATUSES, CMS_CONTENT_TYPES, hasPermission, type CmsContentStatus } from '../../../../packages/shared/types/index';
import { allocateDocumentSequence, db, schema, nowUtc, toDatabaseTimestamp } from '../../database/index';
import type { AuthenticatedRequest } from '../../middleware/auth';
import { AppError } from '../../middleware/errorHandler';
import { writeAuditLog } from '../../services/auditService';

// Content-domain validation, normalisation, serialisation and lifecycle helpers.
// HTTP route registration remains in routes/content.ts.
const contentInputSchema = z.object({
  type: z.enum(CMS_CONTENT_TYPES),
  title: z.string().trim().max(200).default(''),
  subtitle: z.string().trim().max(255).default(''),
  summary: z.string().trim().max(2000).default(''),
  body: z.unknown(),
  category: z.string().trim().max(120).default(''),
  authorDepartment: z.string().trim().max(160).default(''),
  location: z.string().trim().max(180).default(''),
  coverImageUrl: z.string().trim().max(500).default(''),
  coverAltText: z.string().trim().max(255).default(''),
  tags: z.array(z.string().trim().min(1).max(60)).max(30).default([]),
  attachments: z.array(z.object({
    url: z.string().trim().min(1).max(500),
    name: z.string().trim().min(1).max(180),
    mimeType: z.string().trim().max(100).default('application/octet-stream'),
  })).max(30).default([]),
  externalUrl: z.string().trim().max(500).default(''),
  scheduledAt: z.string().datetime({ offset: true }).nullable().default(null),
  expiresAt: z.string().datetime({ offset: true }).nullable().default(null),
  isFeatured: z.boolean().default(false),
  seoTitle: z.string().trim().max(180).default(''),
  seoDescription: z.string().trim().max(320).default(''),
});

type ContentInput = z.infer<typeof contentInputSchema>;

export function parseId(value: string): number {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id < 1) throw new AppError(400, 'Invalid content identifier.');
  return id;
}

function parseContentBody(value: unknown): string {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
    (value as Record<string, unknown>).type !== 'doc') {
    throw new AppError(400, 'Content body must be a structured rich-text document.');
  }
  const json = JSON.stringify(value);
  if (json.length > 1_800_000) throw new AppError(413, 'Rich-text content exceeds the 1.8 MB limit.');
  const root = value as Record<string, unknown>;
  if (root.content !== undefined && !Array.isArray(root.content)) {
    throw new AppError(400, 'Content body contains an invalid document structure.');
  }
  const stack = ((root.content || []) as unknown[]).map((node) => ({ node, depth: 1 }));
  let nodeCount = 0;
  while (stack.length) {
    const { node: current, depth } = stack.pop()!;
    if (!current || typeof current !== 'object' || Array.isArray(current)) {
      throw new AppError(400, 'Content body contains an invalid node.');
    }
    const node = current as Record<string, unknown>;
    if (typeof node.type !== 'string' || node.type.length > 80 ||
      (node.text !== undefined && typeof node.text !== 'string') ||
      (node.content !== undefined && !Array.isArray(node.content)) ||
      (node.attrs !== undefined && (!node.attrs || typeof node.attrs !== 'object' || Array.isArray(node.attrs))) ||
      (node.marks !== undefined && !Array.isArray(node.marks))) {
      throw new AppError(400, 'Content body contains an invalid node.');
    }
    nodeCount += 1;
    if (nodeCount > 40_000 || depth > 50) throw new AppError(400, 'Content body exceeds supported structure limits.');
    if (node.type === 'image') {
      const source = (node.attrs as Record<string, unknown> | undefined)?.src;
      if (typeof source !== 'string' || !isSafePublicUrl(source)) {
        throw new AppError(400, 'Images must use an HTTPS URL or an approved HumanityBridge SS media URL.');
      }
    }
    for (const child of (node.content || []) as unknown[]) stack.push({ node: child, depth: depth + 1 });
  }
  return json;
}

function isSafePublicUrl(value: string): boolean {
  if (value.startsWith('/api/v1/media/public/')) return true;
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password;
  } catch {
    return false;
  }
}

function parseOptionalUrl(value: string, field: string): string | null {
  if (!value) return null;
  if (!isSafePublicUrl(value)) throw new AppError(400, `${field} must be an HTTP(S) URL.`);
  return value;
}

export function toSlug(value: string): string {
  const normalized = value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
  const base = normalized.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 160);
  return `${base || 'content'}-${crypto.randomBytes(3).toString('hex')}`;
}

export function parseInput(value: unknown): ContentInput & { bodyJson: string } {
  const input = contentInputSchema.parse(value);
  return {
    ...input,
    bodyJson: parseContentBody(input.body),
  };
}

export function contentValues(input: ContentInput & { bodyJson: string }, authorId: number) {
  const title = input.title || 'Untitled ' + input.type.toLowerCase().replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
  return {
    type: input.type,
    slug: toSlug(title),
    title,
    subtitle: input.subtitle || null,
    summary: input.summary,
    bodyJson: input.bodyJson,
    category: input.category || null,
    authorId,
    authorDepartment: input.authorDepartment || null,
    location: input.location || null,
    coverImageUrl: parseOptionalUrl(input.coverImageUrl, 'Featured image'),
    coverAltText: input.coverAltText || null,
    tagsJson: JSON.stringify(input.tags),
    attachmentsJson: JSON.stringify(input.attachments.map((attachment) => ({
      ...attachment,
      url: parseOptionalUrl(attachment.url, 'Attachment URL'),
    }))),
    externalUrl: parseOptionalUrl(input.externalUrl, 'External link'),
    scheduledAt: toDatabaseTimestamp(input.scheduledAt),
    expiresAt: toDatabaseTimestamp(input.expiresAt),
    isFeatured: input.isFeatured,
    seoTitle: input.seoTitle || null,
    seoDescription: input.seoDescription || null,
  };
}

export function publicVisibility() {
  const now = nowUtc();
  return and(
    isNull(schema.cmsContent.deletedAt),
    or(
      eq(schema.cmsContent.status, 'PUBLISHED'),
      and(eq(schema.cmsContent.status, 'SCHEDULED'), lte(schema.cmsContent.scheduledAt, now)),
    ),
    or(isNull(schema.cmsContent.expiresAt), gt(schema.cmsContent.expiresAt, now)),
  );
}

export function recordToApi(
  row: typeof schema.cmsContent.$inferSelect & { authorName?: string | null },
  editHistory?: { lastEditorName: string | null; lastEditedAt: string } | null,
) {
  return {
    ...row,
    body: JSON.parse(row.bodyJson) as unknown,
    tags: row.tagsJson ? JSON.parse(row.tagsJson) as string[] : [],
    attachments: row.attachmentsJson
      ? JSON.parse(row.attachmentsJson) as Array<{ url: string; name: string; mimeType: string }>
      : [],
    authorName: row.authorName || null,
    wasEdited: Boolean(editHistory),
    lastEditorName: editHistory?.lastEditorName || null,
    lastEditedAt: editHistory?.lastEditedAt || null,
  };
}

export function hasWrittenContent(bodyJson: string): boolean {
  const value = JSON.parse(bodyJson) as { content?: Array<Record<string, unknown>> };
  const stack = [...(value.content || [])];
  while (stack.length) {
    const node = stack.pop()!;
    if (typeof node.text === 'string' && node.text.trim()) return true;
    if (Array.isArray(node.content)) stack.push(...node.content as Array<Record<string, unknown>>);
  }
  return false;
}

export async function writeContentAudit(
  req: AuthenticatedRequest,
  contentId: number,
  action: string,
  details: Record<string, unknown>,
) {
  await writeAuditLog({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    action,
    resourceType: 'cms_content',
    resourceId: contentId,
    details,
    ipAddress: req.ip,
  });
}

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
