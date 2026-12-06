import {
  mysqlTable,
  bigint,
  varchar,
  text,
  boolean,
  timestamp,
  decimal,
  int,
  index,
  uniqueIndex,
  foreignKey,
} from 'drizzle-orm/mysql-core';
import { users } from './identity';
import { humanitarianCases } from './humanitarian';
import { mediaFiles } from './governance';

export const campaigns = mysqlTable(
  'campaigns',
  {
    id: bigint('id', { mode: 'number', unsigned: true }).autoincrement().primaryKey(),
    slug: varchar('slug', { length: 180 }).notNull(),
    title: varchar('title', { length: 200 }).notNull(),
    category: varchar('category', { length: 80 }).notNull().default('Other'),
    summary: text('summary').notNull(),
    description: text('description').notNull(),
    objectives: text('objectives'),
    targetAmount: decimal('target_amount', { precision: 14, scale: 2 }).notNull(),
    raisedAmount: decimal('raised_amount', { precision: 14, scale: 2 }).notNull().default('0.00'),
    currency: varchar('currency', { length: 3 }).notNull().default('USD'),
    coverImageUrl: varchar('cover_image_url', { length: 500 }),
    coverMediaId: bigint('cover_media_id', { mode: 'number', unsigned: true }).references(() => mediaFiles.id),
    coverAltText: varchar('cover_alt_text', { length: 255 }),
    galleryJson: text('gallery_json'),
    beneficiaryTarget: int('beneficiary_target'),
    expectedImpact: text('expected_impact'),
    location: varchar('location', { length: 180 }),
    publicationAt: timestamp('publication_at', { fsp: 3 }),
    publicationRequestedBy: bigint('publication_requested_by', { mode: 'number', unsigned: true }).references(() => users.id),
    timezone: varchar('timezone', { length: 64 }).notNull().default('Africa/Juba'),
    reviewerId: bigint('reviewer_id', { mode: 'number', unsigned: true }).references(() => users.id),
    internalNotes: text('internal_notes'),
    status: varchar('status', { length: 32 }).notNull().default('DRAFT'),
    startDate: timestamp('start_date', { fsp: 3 }).notNull(),
    endDate: timestamp('end_date', { fsp: 3 }).notNull(),
    createdBy: bigint('created_by', { mode: 'number', unsigned: true })
      .notNull()
      .references(() => users.id),
    deletedAt: timestamp('deleted_at', { fsp: 3 }),
    createdAt: timestamp('created_at', { fsp: 3 }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { fsp: 3 }).defaultNow().notNull(),
  },
  (table) => ({
    slugUnique: uniqueIndex('ux_campaigns_slug').on(table.slug),
    statusIdx: index('ix_campaigns_status').on(table.status),
  }),
);

export const campaignImpactReports = mysqlTable(
  'campaign_impact_reports',
  {
    id: bigint('id', { mode: 'number', unsigned: true }).autoincrement().primaryKey(),
    campaignId: bigint('campaign_id', { mode: 'number', unsigned: true })
      .notNull()
      .references(() => campaigns.id),
    coordinatorId: bigint('coordinator_id', { mode: 'number', unsigned: true })
      .notNull()
      .references(() => users.id),
    actualBeneficiariesReached: int('actual_beneficiaries_reached').notNull(),
    fundsUtilized: decimal('funds_utilized', { precision: 14, scale: 2 }).notNull(),
    currency: varchar('currency', { length: 3 }).notNull(),
    activitiesCompleted: text('activities_completed').notNull(),
    outcomesAchieved: text('outcomes_achieved').notNull(),
    evidenceMediaId: bigint('evidence_media_id', { mode: 'number', unsigned: true }).references(() => mediaFiles.id),
    status: varchar('status', { length: 32 }).notNull().default('PENDING_REVIEW'),
    verificationNotes: text('verification_notes'),
    verifiedBy: bigint('verified_by', { mode: 'number', unsigned: true }).references(() => users.id),
    submittedAt: timestamp('submitted_at', { fsp: 3 }).defaultNow().notNull(),
    verifiedAt: timestamp('verified_at', { fsp: 3 }),
  },
  (table) => ({
    campaignIdx: index('ix_campaign_impact_reports_campaign').on(table.campaignId),
    statusIdx: index('ix_campaign_impact_reports_status').on(table.status),
  }),
);

export const campaignCases = mysqlTable('campaign_cases', {
  id: bigint('id', { mode: 'number', unsigned: true }).autoincrement().primaryKey(),
  campaignId: bigint('campaign_id', { mode: 'number', unsigned: true })
    .notNull()
    .references(() => campaigns.id, { onDelete: 'cascade' }),
  caseId: bigint('case_id', { mode: 'number', unsigned: true })
    .notNull()
    .references(() => humanitarianCases.id, { onDelete: 'cascade' }),
});

export const campaignPublications = mysqlTable(
  'campaign_publications',
  {
    id: bigint('id', { mode: 'number', unsigned: true }).autoincrement().primaryKey(),
    campaignId: bigint('campaign_id', { mode: 'number', unsigned: true })
      .notNull()
      .references(() => campaigns.id, { onDelete: 'cascade' }),
    publishedBy: bigint('published_by', { mode: 'number', unsigned: true })
      .notNull()
      .references(() => users.id),
    publishedAt: timestamp('published_at', { fsp: 3 }).defaultNow().notNull(),
  },
  (table) => ({
    campaignUnique: uniqueIndex('ux_campaign_publications_campaign').on(table.campaignId),
  }),
);

export const campaignAssignments = mysqlTable(
  'campaign_assignments',
  {
    id: bigint('id', { mode: 'number', unsigned: true }).autoincrement().primaryKey(),
    campaignId: bigint('campaign_id', { mode: 'number', unsigned: true })
      .notNull()
      .references(() => campaigns.id, { onDelete: 'cascade' }),
    coordinatorId: bigint('coordinator_id', { mode: 'number', unsigned: true })
      .notNull()
      .references(() => users.id),
    assignedBy: bigint('assigned_by', { mode: 'number', unsigned: true })
      .notNull()
      .references(() => users.id),
    assignmentReason: text('assignment_reason').notNull(),
    assignedAt: timestamp('assigned_at', { fsp: 3 }).defaultNow().notNull(),
    endedAt: timestamp('ended_at', { fsp: 3 }),
  },
  (table) => ({
    campaignIdx: index('ix_campaign_assignments_campaign').on(table.campaignId),
    coordinatorIdx: index('ix_campaign_assignments_coordinator').on(table.coordinatorId),
  }),
);

export const donations = mysqlTable(
  'donations',
  {
    id: bigint('id', { mode: 'number', unsigned: true }).autoincrement().primaryKey(),
    donationReference: varchar('donation_reference', { length: 64 }).notNull(),
    campaignId: bigint('campaign_id', { mode: 'number', unsigned: true }).references(() => campaigns.id),
    caseId: bigint('case_id', { mode: 'number', unsigned: true }).references(() => humanitarianCases.id),
    amount: decimal('amount', { precision: 14, scale: 2 }).notNull(),
    currency: varchar('currency', { length: 3 }).notNull().default('USD'),
    donorName: varchar('donor_name', { length: 120 }).notNull(),
    donorEmail: varchar('donor_email', { length: 255 }).notNull(),
    isAnonymous: boolean('is_anonymous').notNull().default(false),
    dedicationNote: varchar('dedication_note', { length: 300 }),
    status: varchar('status', { length: 32 }).notNull().default('INITIATED'),
    paymentChannel: varchar('payment_channel', { length: 48 }).notNull(),
    confirmedAt: timestamp('confirmed_at', { fsp: 3 }),
    createdAt: timestamp('created_at', { fsp: 3 }).defaultNow().notNull(),
  },
  (table) => ({
    refUnique: uniqueIndex('ux_donations_reference').on(table.donationReference),
    statusIdx: index('ix_donations_status').on(table.status),
  }),
);

export const externalContributionRecords = mysqlTable(
  'external_contribution_records',
  {
    id: bigint('id', { mode: 'number', unsigned: true }).autoincrement().primaryKey(),
    donationId: bigint('donation_id', { mode: 'number', unsigned: true })
      .notNull(),
    submittedBy: bigint('submitted_by', { mode: 'number', unsigned: true })
      .notNull(),
    evidenceMediaId: bigint('evidence_media_id', { mode: 'number', unsigned: true })
      .notNull(),
    bankName: varchar('bank_name', { length: 120 }).notNull(),
    bankReference: varchar('bank_reference', { length: 120 }).notNull(),
    transferDate: timestamp('transfer_date', { fsp: 3 }).notNull(),
    notes: text('notes').notNull(),
    status: varchar('status', { length: 24 }).notNull().default('PENDING_REVIEW'),
    reviewedBy: bigint('reviewed_by', { mode: 'number', unsigned: true }),
    verificationNotes: text('verification_notes'),
    receiptNumber: varchar('receipt_number', { length: 64 }),
    reviewedAt: timestamp('reviewed_at', { fsp: 3 }),
    receiptIssuedAt: timestamp('receipt_issued_at', { fsp: 3 }),
    createdAt: timestamp('created_at', { fsp: 3 }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { fsp: 3 }).defaultNow().notNull(),
  },
  (table) => ({
    donationUnique: uniqueIndex('ux_external_contribution_donation').on(table.donationId),
    bankReferenceUnique: uniqueIndex('ux_external_contribution_bank_reference').on(table.bankName, table.bankReference),
    receiptUnique: uniqueIndex('ux_external_contribution_receipt').on(table.receiptNumber),
    statusIdx: index('ix_external_contribution_status').on(table.status),
    submitterIdx: index('ix_external_contribution_submitter').on(table.submittedBy),
    donationFk: foreignKey({
      name: 'fk_ext_contrib_donation',
      columns: [table.donationId],
      foreignColumns: [donations.id],
    }),
    submitterFk: foreignKey({
      name: 'fk_ext_contrib_submitter',
      columns: [table.submittedBy],
      foreignColumns: [users.id],
    }),
    evidenceFk: foreignKey({
      name: 'fk_ext_contrib_evidence',
      columns: [table.evidenceMediaId],
      foreignColumns: [mediaFiles.id],
    }),
    reviewerFk: foreignKey({
      name: 'fk_ext_contrib_reviewer',
      columns: [table.reviewedBy],
      foreignColumns: [users.id],
    }),
  }),
);

export const paymentTransactions = mysqlTable(
  'payment_transactions',
  {
    id: bigint('id', { mode: 'number', unsigned: true }).autoincrement().primaryKey(),
    donationId: bigint('donation_id', { mode: 'number', unsigned: true })
      .notNull()
      .references(() => donations.id),
    provider: varchar('provider', { length: 64 }).notNull(),
    providerReference: varchar('provider_reference', { length: 128 }).notNull(),
    amount: decimal('amount', { precision: 14, scale: 2 }).notNull(),
    currency: varchar('currency', { length: 3 }).notNull().default('USD'),
    status: varchar('status', { length: 32 }).notNull(),
    verifiedByWebhook: boolean('verified_by_webhook').notNull().default(false),
    createdAt: timestamp('created_at', { fsp: 3 }).defaultNow().notNull(),
  },
  (table) => ({
    providerRefUnique: uniqueIndex('ux_payment_provider_ref').on(table.providerReference),
  }),
);

export const paymentWebhookEvents = mysqlTable(
  'payment_webhook_events',
  {
    id: bigint('id', { mode: 'number', unsigned: true }).autoincrement().primaryKey(),
    eventId: varchar('event_id', { length: 128 }).notNull(),
    provider: varchar('provider', { length: 64 }).notNull(),
    signatureValid: boolean('signature_valid').notNull(),
    payloadHash: varchar('payload_hash', { length: 128 }).notNull(),
    processedAt: timestamp('processed_at', { fsp: 3 }).defaultNow().notNull(),
  },
  (table) => ({
    eventUnique: uniqueIndex('ux_webhook_event_id').on(table.eventId),
  }),
);

export const refunds = mysqlTable('refunds', {
  id: bigint('id', { mode: 'number', unsigned: true }).autoincrement().primaryKey(),
  donationId: bigint('donation_id', { mode: 'number', unsigned: true })
    .notNull()
    .references(() => donations.id),
  amount: decimal('amount', { precision: 14, scale: 2 }).notNull(),
  currency: varchar('currency', { length: 3 }).notNull().default('USD'),
  reason: text('reason').notNull(),
  approvedBy: bigint('approved_by', { mode: 'number', unsigned: true })
    .notNull()
    .references(() => users.id),
  status: varchar('status', { length: 32 }).notNull().default('COMPLETED'),
  createdAt: timestamp('created_at', { fsp: 3 }).defaultNow().notNull(),
});

export const financialRecords = mysqlTable('financial_records', {
  id: bigint('id', { mode: 'number', unsigned: true }).autoincrement().primaryKey(),
  entryType: varchar('entry_type', { length: 32 }).notNull(),
  referenceCode: varchar('reference_code', { length: 64 }).notNull(),
  amount: decimal('amount', { precision: 14, scale: 2 }).notNull(),
  currency: varchar('currency', { length: 3 }).notNull().default('USD'),
  campaignId: bigint('campaign_id', { mode: 'number', unsigned: true }).references(() => campaigns.id),
  caseId: bigint('case_id', { mode: 'number', unsigned: true }).references(() => humanitarianCases.id),
  description: text('description').notNull(),
  recordedAt: timestamp('recorded_at', { fsp: 3 }).defaultNow().notNull(),
});

export const financialReconciliations = mysqlTable('financial_reconciliations', {
  id: bigint('id', { mode: 'number', unsigned: true }).autoincrement().primaryKey(),
  donationId: bigint('donation_id', { mode: 'number', unsigned: true })
    .notNull()
    .references(() => donations.id),
  reconciledBy: bigint('reconciled_by', { mode: 'number', unsigned: true })
    .notNull()
    .references(() => users.id),
  reconciliationNote: text('reconciliation_note').notNull(),
  externalLedgerRef: varchar('external_ledger_ref', { length: 128 }).notNull(),
  reconciledAt: timestamp('reconciled_at', { fsp: 3 }).defaultNow().notNull(),
});
