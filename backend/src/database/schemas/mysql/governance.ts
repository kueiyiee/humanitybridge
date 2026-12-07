import {
  mysqlTable,
  bigint,
  varchar,
  text,
  boolean,
  timestamp,
  int,
  smallint,
  index,
  uniqueIndex,
} from 'drizzle-orm/mysql-core';
import { users } from './identity';

export const auditLogs = mysqlTable(
  'audit_logs',
  {
    id: bigint('id', { mode: 'number', unsigned: true }).autoincrement().primaryKey(),
    actorUserId: bigint('actor_user_id', { mode: 'number', unsigned: true }).references(() => users.id),
    actorRole: varchar('actor_role', { length: 48 }),
    action: varchar('action', { length: 120 }).notNull(),
    resourceType: varchar('resource_type', { length: 80 }).notNull(),
    resourceId: varchar('resource_id', { length: 80 }),
    detailsJson: text('details_json'),
    ipAddress: varchar('ip_address', { length: 64 }),
    createdAt: timestamp('created_at', { fsp: 3 }).defaultNow().notNull(),
  },
  (table) => ({
    actorIdx: index('ix_audit_actor').on(table.actorUserId),
    actionIdx: index('ix_audit_action').on(table.action),
  }),
);

export const consentRecords = mysqlTable('consent_records', {
  id: bigint('id', { mode: 'number', unsigned: true }).autoincrement().primaryKey(),
  subjectType: varchar('subject_type', { length: 48 }).notNull(),
  subjectId: bigint('subject_id', { mode: 'number', unsigned: true }).notNull(),
  consentScope: varchar('consent_scope', { length: 120 }).notNull(),
  granted: boolean('granted').notNull(),
  recordedBy: bigint('recorded_by', { mode: 'number', unsigned: true })
    .notNull()
    .references(() => users.id),
  withdrawnAt: timestamp('withdrawn_at', { fsp: 3 }),
  recordedAt: timestamp('recorded_at', { fsp: 3 }).defaultNow().notNull(),
});

export const safeguardingReports = mysqlTable('safeguarding_reports', {
  id: bigint('id', { mode: 'number', unsigned: true }).autoincrement().primaryKey(),
  subjectType: varchar('subject_type', { length: 48 }).notNull(),
  referenceCode: varchar('reference_code', { length: 80 }),
  severity: varchar('severity', { length: 24 }).notNull(),
  description: text('description').notNull(),
  reporterEmail: varchar('reporter_email', { length: 255 }),
  status: varchar('status', { length: 32 }).notNull().default('OPEN'),
  assignedAdminId: bigint('assigned_admin_id', { mode: 'number', unsigned: true }).references(() => users.id),
  resolutionNotes: text('resolution_notes'),
  createdAt: timestamp('created_at', { fsp: 3 }).defaultNow().notNull(),
});

export const privacyRequests = mysqlTable('privacy_requests', {
  id: bigint('id', { mode: 'number', unsigned: true }).autoincrement().primaryKey(),
  requesterEmail: varchar('requester_email', { length: 255 }).notNull(),
  requestType: varchar('request_type', { length: 48 }).notNull(),
  referenceCode: varchar('reference_code', { length: 80 }),
  details: text('details').notNull(),
  status: varchar('status', { length: 32 }).notNull().default('OPEN'),
  handledBy: bigint('handled_by', { mode: 'number', unsigned: true }).references(() => users.id),
  createdAt: timestamp('created_at', { fsp: 3 }).defaultNow().notNull(),
});

export const moderationActions = mysqlTable('moderation_actions', {
  id: bigint('id', { mode: 'number', unsigned: true }).autoincrement().primaryKey(),
  targetType: varchar('target_type', { length: 48 }).notNull(),
  targetId: bigint('target_id', { mode: 'number', unsigned: true }).notNull(),
  actionType: varchar('action_type', { length: 48 }).notNull(),
  reason: text('reason').notNull(),
  moderatorId: bigint('moderator_id', { mode: 'number', unsigned: true })
    .notNull()
    .references(() => users.id),
  createdAt: timestamp('created_at', { fsp: 3 }).defaultNow().notNull(),
});

export const systemSettings = mysqlTable('system_settings', {
  settingKey: varchar('setting_key', { length: 120 }).primaryKey(),
  settingValue: text('setting_value').notNull(),
  isPublic: boolean('is_public').notNull().default(false),
  updatedBy: bigint('updated_by', { mode: 'number', unsigned: true }).references(() => users.id),
  updatedAt: timestamp('updated_at', { fsp: 3 }).defaultNow().notNull(),
});

export const mediaFiles = mysqlTable('media_files', {
  id: bigint('id', { mode: 'number', unsigned: true }).autoincrement().primaryKey(),
  storageScope: varchar('storage_scope', { length: 32 }).notNull(),
  safeFilename: varchar('safe_filename', { length: 255 }).notNull(),
  originalFilename: varchar('original_filename', { length: 255 }),
  mimeType: varchar('mime_type', { length: 120 }).notNull(),
  sizeBytes: int('size_bytes').notNull(),
  uploadedBy: bigint('uploaded_by', { mode: 'number', unsigned: true })
    .notNull()
    .references(() => users.id),
  altText: varchar('alt_text', { length: 255 }),
  createdAt: timestamp('created_at', { fsp: 3 }).defaultNow().notNull(),
});

export const heroBackgroundCollections = mysqlTable(
  'hero_background_collections',
  {
    id: bigint('id', { mode: 'number', unsigned: true }).autoincrement().primaryKey(),
    status: varchar('status', { length: 16 }).notNull().default('DRAFT'),
    isCurrent: boolean('is_current').notNull().default(false),
    createdBy: bigint('created_by', { mode: 'number', unsigned: true }).notNull().references(() => users.id),
    publishedBy: bigint('published_by', { mode: 'number', unsigned: true }).references(() => users.id),
    createdAt: timestamp('created_at', { fsp: 3 }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { fsp: 3 }).defaultNow().notNull(),
    publishedAt: timestamp('published_at', { fsp: 3 }),
  },
  (table) => ({
    currentIdx: index('ix_hero_background_collections_current').on(table.status, table.isCurrent, table.publishedAt),
    ownerIdx: index('ix_hero_background_collections_owner').on(table.createdBy, table.status),
  }),
);

export const heroBackgroundItems = mysqlTable(
  'hero_background_items',
  {
    id: bigint('id', { mode: 'number', unsigned: true }).autoincrement().primaryKey(),
    collectionId: bigint('collection_id', { mode: 'number', unsigned: true })
      .notNull().references(() => heroBackgroundCollections.id, { onDelete: 'cascade' }),
    mediaId: bigint('media_id', { mode: 'number', unsigned: true }).notNull().references(() => mediaFiles.id),
    originalFilename: varchar('original_filename', { length: 255 }).notNull(),
    altText: varchar('alt_text', { length: 255 }).notNull(),
    description: text('description').notNull(),
    displayOrder: int('display_order', { unsigned: true }).notNull(),
    isActive: boolean('is_active').notNull().default(true),
    publicationStatus: varchar('publication_status', { length: 16 }).notNull().default('DRAFT'),
    focalX: smallint('focal_x', { unsigned: true }).notNull().default(50),
    focalY: smallint('focal_y', { unsigned: true }).notNull().default(50),
    updatedBy: bigint('updated_by', { mode: 'number', unsigned: true }).notNull().references(() => users.id),
    createdAt: timestamp('created_at', { fsp: 3 }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { fsp: 3 }).defaultNow().notNull(),
  },
  (table) => ({
    collectionMediaUnique: uniqueIndex('ux_hero_background_items_collection_media').on(table.collectionId, table.mediaId),
    collectionOrderUnique: uniqueIndex('ux_hero_background_items_collection_order').on(table.collectionId, table.displayOrder),
    publicIdx: index('ix_hero_background_items_public').on(
      table.collectionId, table.publicationStatus, table.isActive, table.displayOrder,
    ),
  }),
);

export const activityLogs = mysqlTable('activity_logs', {
  id: bigint('id', { mode: 'number', unsigned: true }).autoincrement().primaryKey(),
  userId: bigint('user_id', { mode: 'number', unsigned: true }).references(() => users.id),
  summary: varchar('summary', { length: 255 }).notNull(),
  createdAt: timestamp('created_at', { fsp: 3 }).defaultNow().notNull(),
});

export const backupRecords = mysqlTable('backup_records', {
  id: bigint('id', { mode: 'number', unsigned: true }).autoincrement().primaryKey(),
  backupType: varchar('backup_type', { length: 48 }).notNull(),
  status: varchar('status', { length: 32 }).notNull(),
  locationLabel: varchar('location_label', { length: 255 }).notNull(),
  recordedAt: timestamp('recorded_at', { fsp: 3 }).defaultNow().notNull(),
});
