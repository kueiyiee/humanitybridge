import { Router } from 'express';
import { and, desc, eq, isNull } from 'drizzle-orm';
import { db, schema, nowUtc, toDatabaseTimestamp } from '../database/index';
import {
  createAssistanceRequestSchema,
  createCampaignImpactReportSchema,
  createCaseSchema,
  createFieldReportSchema,
  createStorySchema,
} from '../../../packages/shared/validation/index';
import { DASHBOARD_ROLES } from '../../../packages/shared/types/index';
import { type AuthenticatedRequest, requireRole } from '../middleware/auth';
import { AppError, asyncHandler } from '../middleware/errorHandler';
import { generateReferenceCode } from '../utils/crypto';
import { writeAuditLog } from '../services/auditService';
import { validateStoryImageUrl } from '../services/storyMediaValidation';

const router = Router();

// Strictly enforce COMMUNITY_COORDINATOR role across all coordinator endpoints
router.use(requireRole(DASHBOARD_ROLES.COMMUNITY_COORDINATOR));

function slugifyTitle(title: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return `${base || 'story'}-${Date.now().toString(36)}`;
}

router.get(
  '/dashboard',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const uid = req.user!.id;

    const myCases = await db
      .select({
        id: schema.humanitarianCases.id,
        referenceCode: schema.humanitarianCases.referenceCode,
        title: schema.humanitarianCases.title,
        status: schema.humanitarianCases.status,
        urgencyLevel: schema.humanitarianCases.urgencyLevel,
        affectedCount: schema.humanitarianCases.affectedCount,
        updatedAt: schema.humanitarianCases.updatedAt,
      })
      .from(schema.humanitarianCases)
      .where(and(eq(schema.humanitarianCases.coordinatorId, uid), isNull(schema.humanitarianCases.deletedAt)))
      .orderBy(desc(schema.humanitarianCases.updatedAt));

    const myStories = await db
      .select({
        id: schema.stories.id,
        slug: schema.stories.slug,
        title: schema.stories.title,
        status: schema.stories.status,
        updatedAt: schema.stories.updatedAt,
      })
      .from(schema.stories)
      .where(and(eq(schema.stories.authorId, uid), isNull(schema.stories.deletedAt)))
      .orderBy(desc(schema.stories.updatedAt));

    const myNotifications = await db
      .select()
      .from(schema.notifications)
      .where(eq(schema.notifications.userId, uid))
      .orderBy(desc(schema.notifications.createdAt))
      .limit(10);

    const recentAnnouncements = await db
      .select()
      .from(schema.announcements)
      .orderBy(desc(schema.announcements.publishedAt))
      .limit(5);

    const summary = {
      totalSubmittedCases: myCases.length,
      pendingVerification: myCases.filter((c) => ['SUBMITTED', 'UNDER_REVIEW', 'INFO_REQUESTED'].includes(c.status)).length,
      approvedCases: myCases.filter((c) => c.status === 'VERIFIED').length,
      rejectedCases: myCases.filter((c) => c.status === 'REJECTED').length,
      draftCases: myCases.filter((c) => c.status === 'DRAFT').length,
      submittedStories: myStories.length,
      publishedStories: myStories.filter((s) => s.status === 'PUBLISHED').length,
      unreadNotifications: myNotifications.filter((n) => !n.isRead).length,
    };

    return res.json({
      success: true,
      message: 'Coordinator dashboard loaded',
      data: {
        summary,
        recentCases: myCases.slice(0, 6),
        recentStories: myStories.slice(0, 5),
        notifications: myNotifications,
        announcements: recentAnnouncements,
      },
    });
  }),
);

router.get(
  '/cases',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const uid = req.user!.id;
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
        isPublic: schema.humanitarianCases.isPublic,
        isChildRelated: schema.humanitarianCases.isChildRelated,
        createdAt: schema.humanitarianCases.createdAt,
        updatedAt: schema.humanitarianCases.updatedAt,
        categoryName: schema.caseCategories.name,
        regionName: schema.communityLocations.regionName,
      })
      .from(schema.humanitarianCases)
      .innerJoin(schema.caseCategories, eq(schema.humanitarianCases.categoryId, schema.caseCategories.id))
      .innerJoin(schema.communityLocations, eq(schema.humanitarianCases.locationId, schema.communityLocations.id))
      .where(and(eq(schema.humanitarianCases.coordinatorId, uid), isNull(schema.humanitarianCases.deletedAt)))
      .orderBy(desc(schema.humanitarianCases.updatedAt));

    return res.json({ success: true, message: 'Coordinator cases loaded', data: rows });
  }),
);

router.post(
  '/cases',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const parsed = createCaseSchema.parse(req.body);
    if (!parsed.saveAsDraft && (parsed.isChildRelated || parsed.beneficiaryAgeBand === 'UNDER_18') && !parsed.guardianConsentObtained) {
      throw new AppError(400, 'Cases involving a beneficiary under 18 require documented guardian consent');
    }
    const evidenceRows = parsed.evidenceMediaId
      ? await db.select().from(schema.mediaFiles).where(and(
          eq(schema.mediaFiles.id, parsed.evidenceMediaId),
          eq(schema.mediaFiles.uploadedBy, req.user!.id),
          eq(schema.mediaFiles.storageScope, 'PRIVATE_CASE_EVIDENCE'),
        )).limit(1)
      : [];
    if (parsed.evidenceMediaId && !evidenceRows[0]) {
      throw new AppError(403, 'The selected evidence file is unavailable or is not owned by your account');
    }

    const ts = nowUtc();
    const referenceCode = generateReferenceCode('HB-CASE');
    // Security invariant: coordinators can NEVER create already-verified or public cases
    const initialStatus = parsed.saveAsDraft ? 'DRAFT' : 'SUBMITTED';

    await db.insert(schema.humanitarianCases).values({
      referenceCode,
      title: parsed.title,
      categoryId: parsed.categoryId,
      locationId: parsed.locationId,
      coordinatorId: req.user!.id,
      publicSummary: parsed.publicSummary,
      assistanceNeeded: parsed.assistanceNeeded,
      affectedCount: parsed.affectedCount,
      urgencyLevel: parsed.urgencyLevel,
      estimatedCostUsd: parsed.estimatedCostUsd ?? 0,
      status: initialStatus,
      isPublic: false,
      isChildRelated: parsed.isChildRelated || parsed.beneficiaryAgeBand === 'UNDER_18',
      guardianConsentObtained: parsed.guardianConsentObtained,
      beneficiaryConsentObtained: parsed.beneficiaryConsentObtained,
      beneficiaryFullName: parsed.beneficiaryFullName,
      beneficiaryAgeBand: parsed.beneficiaryAgeBand,
      beneficiaryGender: parsed.beneficiaryGender,
      householdSize: parsed.householdSize,
      beneficiaryPreferredLanguage: parsed.beneficiaryPreferredLanguage || null,
      beneficiaryNeedsNotes: parsed.beneficiaryNeedsNotes || null,
      privateContactName: parsed.privateContactName,
      privateContactPhone: parsed.privateContactPhone,
      privateLocationNotes: parsed.privateLocationNotes,
      createdAt: ts,
      updatedAt: ts,
    });

    const createdRows = await db
      .select()
      .from(schema.humanitarianCases)
      .where(eq(schema.humanitarianCases.referenceCode, referenceCode))
      .limit(1);
    const created = createdRows[0];

    if (evidenceRows[0]) {
      await db.insert(schema.caseDocuments).values({
        caseId: created.id,
        uploadedBy: req.user!.id,
        documentType: 'PRIVATE_CASE_EVIDENCE',
        storageKey: evidenceRows[0].safeFilename,
        originalFilename: evidenceRows[0].safeFilename,
        isConfidential: true,
        createdAt: ts,
      });
    }

    await db.insert(schema.caseStatusHistory).values({
      caseId: created.id,
      previousStatus: null,
      newStatus: initialStatus,
      changedBy: req.user!.id,
      reason: parsed.saveAsDraft ? 'Saved as draft by Community Coordinator' : 'Submitted for administrative verification',
      changedAt: ts,
    });

    await writeAuditLog({
      actorUserId: req.user!.id,
      actorRole: req.user!.role,
      action: 'COORDINATOR_CASE_CREATED',
      resourceType: 'humanitarian_case',
      resourceId: referenceCode,
      details: { status: initialStatus },
      ipAddress: req.ip,
    });

    return res.status(201).json({
      success: true,
      message: parsed.saveAsDraft
        ? 'Case saved to drafts'
        : 'Case submitted securely for Platform Administrator verification',
      data: { id: created.id, referenceCode, status: initialStatus },
    });
  }),
);

router.patch(
  '/cases/:id',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const caseId = Number(req.params.id);
    const rows = await db
      .select()
      .from(schema.humanitarianCases)
      .where(and(eq(schema.humanitarianCases.id, caseId), isNull(schema.humanitarianCases.deletedAt)))
      .limit(1);
    const existing = rows[0];
    if (!existing) throw new AppError(404, 'Case not found');
    if (existing.coordinatorId !== req.user!.id) {
      throw new AppError(403, 'You may only update your own case submissions');
    }
    if (!['DRAFT', 'INFO_REQUESTED'].includes(existing.status)) {
      throw new AppError(400, 'Only draft or info-requested cases can be edited by coordinators');
    }

    const parsed = createCaseSchema.parse(req.body);
    if (!parsed.saveAsDraft && (parsed.isChildRelated || parsed.beneficiaryAgeBand === 'UNDER_18') && !parsed.guardianConsentObtained) {
      throw new AppError(400, 'Cases involving a beneficiary under 18 require documented guardian consent');
    }
    const ts = nowUtc();
    // Coordinator cannot self-approve; submitting moves to SUBMITTED
    const nextStatus = parsed.saveAsDraft ? 'DRAFT' : 'SUBMITTED';

    await db
      .update(schema.humanitarianCases)
      .set({
        title: parsed.title,
        categoryId: parsed.categoryId,
        locationId: parsed.locationId,
        publicSummary: parsed.publicSummary,
        assistanceNeeded: parsed.assistanceNeeded,
        affectedCount: parsed.affectedCount,
        urgencyLevel: parsed.urgencyLevel,
        estimatedCostUsd: parsed.estimatedCostUsd ?? 0,
        status: nextStatus,
        isPublic: false,
        isChildRelated: parsed.isChildRelated || parsed.beneficiaryAgeBand === 'UNDER_18',
        guardianConsentObtained: parsed.guardianConsentObtained,
        beneficiaryConsentObtained: parsed.beneficiaryConsentObtained,
        beneficiaryFullName: parsed.beneficiaryFullName,
        beneficiaryAgeBand: parsed.beneficiaryAgeBand,
        beneficiaryGender: parsed.beneficiaryGender,
        householdSize: parsed.householdSize,
        beneficiaryPreferredLanguage: parsed.beneficiaryPreferredLanguage || null,
        beneficiaryNeedsNotes: parsed.beneficiaryNeedsNotes || null,
        privateContactName: parsed.privateContactName,
        privateContactPhone: parsed.privateContactPhone,
        privateLocationNotes: parsed.privateLocationNotes,
        updatedAt: ts,
      })
      .where(eq(schema.humanitarianCases.id, caseId));

    await db.insert(schema.caseStatusHistory).values({
      caseId,
      previousStatus: existing.status,
      newStatus: nextStatus,
      changedBy: req.user!.id,
      reason: 'Updated by Community Coordinator',
      changedAt: ts,
    });

    return res.json({ success: true, message: 'Case submission updated', data: { id: caseId, status: nextStatus } });
  }),
);


router.get('/bank-transfers', asyncHandler(async (req: AuthenticatedRequest, res) => {
  const rows = await db.select({
    id: schema.bankTransferRecords.id, caseId: schema.bankTransferRecords.caseId,
    caseReference: schema.humanitarianCases.referenceCode, caseTitle: schema.humanitarianCases.title,
    beneficiaryName: schema.bankTransferRecords.beneficiaryName, bankName: schema.bankTransferRecords.bankName,
    bankReference: schema.bankTransferRecords.bankReference, amount: schema.bankTransferRecords.amount,
    currency: schema.bankTransferRecords.currency, transferDate: schema.bankTransferRecords.transferDate,
    purpose: schema.bankTransferRecords.purpose, status: schema.bankTransferRecords.status,
    verificationNotes: schema.bankTransferRecords.verificationNotes, receiptNumber: schema.bankTransferRecords.receiptNumber,
    evidenceMediaId: schema.bankTransferRecords.evidenceMediaId, createdAt: schema.bankTransferRecords.createdAt,
  }).from(schema.bankTransferRecords)
    .innerJoin(schema.humanitarianCases, eq(schema.bankTransferRecords.caseId, schema.humanitarianCases.id))
    .where(eq(schema.humanitarianCases.coordinatorId, req.user!.id))
    .orderBy(desc(schema.bankTransferRecords.createdAt));
  return res.json({ success: true, message: 'Your external bank transfer records loaded', data: rows });
}));

router.post('/bank-transfers', asyncHandler(async (req: AuthenticatedRequest, res) => {
  const caseId = Number(req.body?.caseId);
  const bankName = String(req.body?.bankName || '').trim();
  const bankReference = String(req.body?.bankReference || '').trim();
  const amount = Number(req.body?.amount);
  const currency = String(req.body?.currency || '').trim().toUpperCase();
  const transferDateInput = String(req.body?.transferDate || '').trim();
  const recipientAccountLast4 = String(req.body?.recipientAccountLast4 || '').trim();
  const purpose = String(req.body?.purpose || '').trim();
  const notes = String(req.body?.notes || '').trim();
  const evidenceMediaId = Number(req.body?.evidenceMediaId);

  if (!Number.isSafeInteger(caseId) || caseId < 1 || !bankName || bankName.length > 120 ||
      bankReference.length < 4 || bankReference.length > 120 || !Number.isFinite(amount) ||
      amount <= 0 || amount > 1000000000 || !/^[A-Z]{3}$/.test(currency) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(transferDateInput) ||
      (recipientAccountLast4 && !/^\d{4}$/.test(recipientAccountLast4)) ||
      purpose.length < 3 || purpose.length > 180 || notes.length < 8 || notes.length > 1500 ||
      !Number.isSafeInteger(evidenceMediaId) || evidenceMediaId < 1) {
    throw new AppError(400, 'Complete all required transfer fields with valid values and attach bank evidence.');
  }
  const transferDate = new Date(`${transferDateInput}T12:00:00.000Z`);
  const currentUtcDate = new Date().toISOString().slice(0, 10);
  if (Number.isNaN(transferDate.getTime()) ||
      transferDate.toISOString().slice(0, 10) !== transferDateInput ||
      transferDateInput > currentUtcDate) {
    throw new AppError(400, 'Transfer date must be valid and cannot be in the future.');
  }
  const caseRows = await db.select().from(schema.humanitarianCases).where(eq(schema.humanitarianCases.id, caseId)).limit(1);
  const targetCase = caseRows[0];
  if (!targetCase || targetCase.coordinatorId !== req.user!.id || targetCase.status !== 'VERIFIED') {
    throw new AppError(403, 'You may only record external transfers for your own verified cases.');
  }
  if (!targetCase.beneficiaryFullName) throw new AppError(400, 'Register the beneficiary before recording a transfer.');
  const mediaRows = await db.select().from(schema.mediaFiles).where(eq(schema.mediaFiles.id, evidenceMediaId)).limit(1);
  const evidence = mediaRows[0];
  if (!evidence || evidence.storageScope !== 'PRIVATE_CASE_EVIDENCE' || evidence.uploadedBy !== req.user!.id) {
    throw new AppError(403, 'Transfer evidence must be a private file uploaded by your account.');
  }
  const duplicate = await db.select({ id: schema.bankTransferRecords.id }).from(schema.bankTransferRecords)
    .where(and(eq(schema.bankTransferRecords.bankName, bankName), eq(schema.bankTransferRecords.bankReference, bankReference))).limit(1);
  if (duplicate[0]) throw new AppError(409, 'This bank transaction reference has already been recorded.');

  const ts = nowUtc();
  await db.insert(schema.bankTransferRecords).values({
    caseId, beneficiaryName: targetCase.beneficiaryFullName, bankName, bankReference, amount, currency,
    transferDate: toDatabaseTimestamp(transferDate), recipientAccountLast4: recipientAccountLast4 || null,
    purpose, notes, evidenceMediaId, status: 'PENDING_REVIEW', recordedBy: req.user!.id, createdAt: ts, updatedAt: ts,
  });
  await writeAuditLog({
    actorUserId: req.user!.id, actorRole: req.user!.role, action: 'COORDINATOR_BANK_TRANSFER_RECORDED',
    resourceType: 'bank_transfer', resourceId: bankReference,
    details: { caseReference: targetCase.referenceCode, amount, currency, evidenceMediaId }, ipAddress: req.ip,
  });
  return res.status(201).json({ success: true, message: 'External bank transfer evidence submitted for independent administrative review.', data: { caseReference: targetCase.referenceCode, status: 'PENDING_REVIEW' } });
}));

router.get('/bank-transfers/:id/receipt', asyncHandler(async (req: AuthenticatedRequest, res) => {
  const transferId = Number(req.params.id);
  const rows = await db.select({
    id: schema.bankTransferRecords.id, receiptNumber: schema.bankTransferRecords.receiptNumber,
    beneficiaryName: schema.bankTransferRecords.beneficiaryName, bankName: schema.bankTransferRecords.bankName,
    bankReference: schema.bankTransferRecords.bankReference, amount: schema.bankTransferRecords.amount,
    currency: schema.bankTransferRecords.currency, transferDate: schema.bankTransferRecords.transferDate,
    recipientAccountLast4: schema.bankTransferRecords.recipientAccountLast4, purpose: schema.bankTransferRecords.purpose,
    notes: schema.bankTransferRecords.notes, verificationNotes: schema.bankTransferRecords.verificationNotes,
    verifiedAt: schema.bankTransferRecords.verifiedAt, receiptIssuedAt: schema.bankTransferRecords.receiptIssuedAt,
    caseReference: schema.humanitarianCases.referenceCode, caseTitle: schema.humanitarianCases.title,
  }).from(schema.bankTransferRecords)
    .innerJoin(schema.humanitarianCases, eq(schema.bankTransferRecords.caseId, schema.humanitarianCases.id))
    .where(and(eq(schema.bankTransferRecords.id, transferId), eq(schema.humanitarianCases.coordinatorId, req.user!.id), eq(schema.bankTransferRecords.status, 'VERIFIED')))
    .limit(1);
  if (!rows[0] || !rows[0].receiptNumber) throw new AppError(404, 'Verified transfer receipt not found.');
  return res.json({ success: true, message: 'Verified transfer receipt loaded', data: rows[0] });
}));

router.get('/external-contributions', asyncHandler(async (req: AuthenticatedRequest, res) => {
  const rows = await db.select({
    id: schema.externalContributionRecords.id,
    donationReference: schema.donations.donationReference,
    campaignTitle: schema.campaigns.title,
    amount: schema.donations.amount,
    currency: schema.donations.currency,
    donorName: schema.donations.donorName,
    isAnonymous: schema.donations.isAnonymous,
    bankName: schema.externalContributionRecords.bankName,
    bankReference: schema.externalContributionRecords.bankReference,
    transferDate: schema.externalContributionRecords.transferDate,
    notes: schema.externalContributionRecords.notes,
    status: schema.externalContributionRecords.status,
    verificationNotes: schema.externalContributionRecords.verificationNotes,
    receiptNumber: schema.externalContributionRecords.receiptNumber,
    evidenceMediaId: schema.externalContributionRecords.evidenceMediaId,
    createdAt: schema.externalContributionRecords.createdAt,
  }).from(schema.externalContributionRecords)
    .innerJoin(schema.donations, eq(schema.externalContributionRecords.donationId, schema.donations.id))
    .leftJoin(schema.campaigns, eq(schema.donations.campaignId, schema.campaigns.id))
    .where(eq(schema.externalContributionRecords.submittedBy, req.user!.id))
    .orderBy(desc(schema.externalContributionRecords.createdAt));
  return res.json({ success: true, message: 'Your external contributions loaded.', data: rows });
}));

router.post('/external-contributions', asyncHandler(async (req: AuthenticatedRequest, res) => {
  const donorName = String(req.body?.donorName || '').trim();
  const donorEmail = String(req.body?.donorEmail || '').trim().toLowerCase();
  const amount = Number(req.body?.amount);
  const currency = String(req.body?.currency || '').trim().toUpperCase();
  const bankName = String(req.body?.bankName || '').trim();
  const bankReference = String(req.body?.bankReference || '').trim();
  const transferDateInput = String(req.body?.transferDate || '').trim();
  const notes = String(req.body?.notes || '').trim();
  const evidenceMediaId = Number(req.body?.evidenceMediaId);
  const isAnonymous = req.body?.isAnonymous === true;
  const campaignIdInput = req.body?.campaignId;
  const campaignId = campaignIdInput === undefined || campaignIdInput === null || campaignIdInput === ''
    ? null
    : Number(campaignIdInput);

  if (!donorName || donorName.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(donorEmail) ||
      donorEmail.length > 255 || !Number.isFinite(amount) || amount <= 0 || amount > 1000000000 ||
      Math.abs(amount * 100 - Math.round(amount * 100)) > 0.000001 || !/^[A-Z]{3}$/.test(currency) ||
      !bankName || bankName.length > 120 || bankReference.length < 4 || bankReference.length > 120 ||
      !/^\d{4}-\d{2}-\d{2}$/.test(transferDateInput) || notes.length < 8 || notes.length > 1500 ||
      !Number.isSafeInteger(evidenceMediaId) || evidenceMediaId < 1 ||
      (typeof req.body?.isAnonymous !== 'boolean') ||
      (campaignId !== null && (!Number.isSafeInteger(campaignId) || campaignId < 1))) {
    throw new AppError(400, 'Complete the donor, transfer, and evidence fields with valid values.');
  }

  const transferDate = new Date(`${transferDateInput}T12:00:00.000Z`);
  const currentUtcDate = new Date().toISOString().slice(0, 10);
  if (Number.isNaN(transferDate.getTime()) ||
      transferDate.toISOString().slice(0, 10) !== transferDateInput ||
      transferDateInput > currentUtcDate) {
    throw new AppError(400, 'Transfer date must be valid and cannot be in the future.');
  }
  if (campaignId !== null) {
    const campaigns = await db.select({ id: schema.campaigns.id })
      .from(schema.campaigns)
      .where(and(
        eq(schema.campaigns.id, campaignId),
        eq(schema.campaigns.status, 'ACTIVE'),
        isNull(schema.campaigns.deletedAt),
      ))
      .limit(1);
    if (!campaigns[0]) throw new AppError(400, 'Select an active campaign or leave the contribution unassigned.');
  }

  const evidenceRows = await db.select().from(schema.mediaFiles)
    .where(eq(schema.mediaFiles.id, evidenceMediaId)).limit(1);
  const evidence = evidenceRows[0];
  if (!evidence || evidence.storageScope !== 'PRIVATE_CASE_EVIDENCE' || evidence.uploadedBy !== req.user!.id) {
    throw new AppError(403, 'Contribution evidence must be privately uploaded by your account.');
  }
  const duplicate = await db.select({ id: schema.externalContributionRecords.id })
    .from(schema.externalContributionRecords)
    .where(and(
      eq(schema.externalContributionRecords.bankName, bankName),
      eq(schema.externalContributionRecords.bankReference, bankReference),
    ))
    .limit(1);
  if (duplicate[0]) throw new AppError(409, 'This bank transaction reference has already been submitted.');

  const donationReference = generateReferenceCode('HB-DON');
  const timestamp = nowUtc();
  let externalContributionId = 0;
  await db.transaction(async (tx) => {
    await tx.insert(schema.donations).values({
      donationReference,
      campaignId,
      caseId: null,
      amount,
      currency,
      donorName,
      donorEmail,
      isAnonymous,
      dedicationNote: null,
      status: 'PENDING_REVIEW',
      paymentChannel: 'EXTERNAL_BANK_TRANSFER',
      confirmedAt: null,
      createdAt: timestamp,
    });
    const donationRows = await tx.select({ id: schema.donations.id })
      .from(schema.donations)
      .where(eq(schema.donations.donationReference, donationReference))
      .limit(1);
    if (!donationRows[0]) throw new AppError(500, 'Contribution record could not be confirmed after saving.');
    await tx.insert(schema.externalContributionRecords).values({
      donationId: donationRows[0].id,
      submittedBy: req.user!.id,
      evidenceMediaId,
      bankName,
      bankReference,
      transferDate: toDatabaseTimestamp(transferDate),
      notes,
      status: 'PENDING_REVIEW',
      reviewedBy: null,
      verificationNotes: null,
      receiptNumber: null,
      reviewedAt: null,
      receiptIssuedAt: null,
      createdAt: timestamp,
      updatedAt: timestamp,
    });
    const savedRows = await tx.select({ id: schema.externalContributionRecords.id })
      .from(schema.externalContributionRecords)
      .where(eq(schema.externalContributionRecords.donationId, donationRows[0].id))
      .limit(1);
    if (!savedRows[0]) throw new AppError(500, 'Contribution submission could not be confirmed after saving.');
    externalContributionId = savedRows[0].id;
  });

  await writeAuditLog({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    action: 'COORDINATOR_EXTERNAL_CONTRIBUTION_SUBMITTED',
    resourceType: 'donation',
    resourceId: donationReference,
    details: { amount, currency, campaignId, bankReference, evidenceMediaId },
    ipAddress: req.ip,
  });
  return res.status(201).json({
    success: true,
    message: 'External contribution submitted for independent review.',
    data: { id: externalContributionId, donationReference, status: 'PENDING_REVIEW' },
  });
}));

router.get('/external-contributions/:id/receipt', asyncHandler(async (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1) throw new AppError(400, 'Invalid contribution identifier.');
  const rows = await db.select({
    receiptNumber: schema.externalContributionRecords.receiptNumber,
    receiptIssuedAt: schema.externalContributionRecords.receiptIssuedAt,
    verifiedAt: schema.externalContributionRecords.reviewedAt,
    verificationNotes: schema.externalContributionRecords.verificationNotes,
    donationReference: schema.donations.donationReference,
    donorName: schema.donations.donorName,
    amount: schema.donations.amount,
    currency: schema.donations.currency,
    isAnonymous: schema.donations.isAnonymous,
    campaignTitle: schema.campaigns.title,
    bankName: schema.externalContributionRecords.bankName,
    bankReference: schema.externalContributionRecords.bankReference,
    transferDate: schema.externalContributionRecords.transferDate,
  }).from(schema.externalContributionRecords)
    .innerJoin(schema.donations, eq(schema.externalContributionRecords.donationId, schema.donations.id))
    .leftJoin(schema.campaigns, eq(schema.donations.campaignId, schema.campaigns.id))
    .where(and(
      eq(schema.externalContributionRecords.id, id),
      eq(schema.externalContributionRecords.submittedBy, req.user!.id),
      eq(schema.externalContributionRecords.status, 'VERIFIED'),
    ))
    .limit(1);
  if (!rows[0] || !rows[0].receiptNumber) throw new AppError(404, 'Verified contribution receipt not found.');
  return res.json({ success: true, message: 'Verified contribution receipt loaded.', data: rows[0] });
}));

router.get(
  '/stories',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const rows = await db
      .select({
        id: schema.stories.id,
        slug: schema.stories.slug,
        title: schema.stories.title,
        regionName: schema.stories.regionName,
        status: schema.stories.status,
        anonymousPublication: schema.stories.anonymousPublication,
        createdAt: schema.stories.createdAt,
        updatedAt: schema.stories.updatedAt,
        categoryName: schema.storyCategories.name,
      })
      .from(schema.stories)
      .innerJoin(schema.storyCategories, eq(schema.stories.categoryId, schema.storyCategories.id))
      .where(and(eq(schema.stories.authorId, req.user!.id), isNull(schema.stories.deletedAt)))
      .orderBy(desc(schema.stories.updatedAt));

    return res.json({ success: true, message: 'Coordinator stories loaded', data: rows });
  }),
);

router.post(
  '/stories',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const parsed = createStorySchema.parse(req.body);
    const coverImageUrl = parsed.coverImageUrl
      ? await validateStoryImageUrl(parsed.coverImageUrl)
      : null;
    if (parsed.isMinorSubject && !parsed.guardianConsentRecorded) {
      throw new AppError(400, 'Minor-related stories require documented guardian consent');
    }

    const ts = nowUtc();
    const slug = slugifyTitle(parsed.title);
    // Security invariant: stories submitted by coordinators NEVER auto-publish
    const status = parsed.saveAsDraft ? 'DRAFT' : 'SUBMITTED';

    await db.insert(schema.stories).values({
      slug,
      title: parsed.title,
      categoryId: parsed.categoryId,
      authorId: req.user!.id,
      regionName: parsed.regionName,
      excerpt: parsed.excerpt,
      body: parsed.body,
      coverImageUrl,
      anonymousPublication: parsed.anonymousPublication || parsed.isMinorSubject,
      isMinorSubject: parsed.isMinorSubject,
      status,
      languageCode: 'en',
      createdAt: ts,
      updatedAt: ts,
    });

    const createdRows = await db.select().from(schema.stories).where(eq(schema.stories.slug, slug)).limit(1);
    const story = createdRows[0];

    await db.insert(schema.storyConsents).values({
      storyId: story.id,
      consentStory: parsed.consentStory,
      consentMedia: parsed.consentMedia,
      consentIdentity: parsed.anonymousPublication ? false : parsed.consentIdentity,
      guardianConsentRecorded: parsed.guardianConsentRecorded,
      recordedAt: ts,
    });

    await db.insert(schema.consentRecords).values({
      subjectType: 'STORY',
      subjectId: story.id,
      consentScope: 'STORY_PUBLICATION',
      granted: parsed.consentStory,
      recordedBy: req.user!.id,
      recordedAt: ts,
    });

    return res.status(201).json({
      success: true,
      message: parsed.saveAsDraft
        ? 'Story draft saved'
        : 'Story submitted for editorial & safeguarding approval before publication',
      data: { id: story.id, slug, status },
    });
  }),
);

router.get(
  '/assistance-requests',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const rows = await db
      .select({
        id: schema.assistanceRequests.id,
        caseId: schema.assistanceRequests.caseId,
        caseReference: schema.humanitarianCases.referenceCode,
        caseTitle: schema.humanitarianCases.title,
        supportType: schema.assistanceRequests.supportType,
        requestedAmountUsd: schema.assistanceRequests.requestedAmountUsd,
        justification: schema.assistanceRequests.justification,
        status: schema.assistanceRequests.status,
        adminFeedback: schema.assistanceRequests.adminFeedback,
        createdAt: schema.assistanceRequests.createdAt,
      })
      .from(schema.assistanceRequests)
      .innerJoin(schema.humanitarianCases, eq(schema.assistanceRequests.caseId, schema.humanitarianCases.id))
      .where(eq(schema.assistanceRequests.coordinatorId, req.user!.id))
      .orderBy(desc(schema.assistanceRequests.createdAt));

    return res.json({ success: true, message: 'Assistance requests loaded', data: rows });
  }),
);

router.post(
  '/assistance-requests',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const parsed = createAssistanceRequestSchema.parse(req.body);
    const caseRows = await db
      .select()
      .from(schema.humanitarianCases)
      .where(eq(schema.humanitarianCases.id, parsed.caseId))
      .limit(1);
    const targetCase = caseRows[0];
    if (!targetCase || targetCase.coordinatorId !== req.user!.id) {
      throw new AppError(403, 'You may only request assistance for your own assigned cases');
    }

    const ts = nowUtc();
    await db.insert(schema.assistanceRequests).values({
      caseId: parsed.caseId,
      coordinatorId: req.user!.id,
      supportType: parsed.supportType,
      requestedAmountUsd: parsed.requestedAmountUsd,
      justification: parsed.justification,
      status: 'SUBMITTED',
      createdAt: ts,
      updatedAt: ts,
    });

    return res.status(201).json({
      success: true,
      message: 'Assistance request submitted for administrative review',
      data: null,
    });
  }),
);

router.get(
  '/reports',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const rows = await db
      .select({
        id: schema.fieldReports.id,
        visitDate: schema.fieldReports.visitDate,
        summary: schema.fieldReports.summary,
        assistanceDelivered: schema.fieldReports.assistanceDelivered,
        peopleReached: schema.fieldReports.peopleReached,
        createdAt: schema.fieldReports.createdAt,
        regionName: schema.communityLocations.regionName,
        caseReference: schema.humanitarianCases.referenceCode,
      })
      .from(schema.fieldReports)
      .innerJoin(schema.communityLocations, eq(schema.fieldReports.locationId, schema.communityLocations.id))
      .leftJoin(schema.humanitarianCases, eq(schema.fieldReports.caseId, schema.humanitarianCases.id))
      .where(eq(schema.fieldReports.coordinatorId, req.user!.id))
      .orderBy(desc(schema.fieldReports.visitDate));

    return res.json({ success: true, message: 'Field reports loaded', data: rows });
  }),
);

router.post(
  '/reports',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const parsed = createFieldReportSchema.parse(req.body);
  const visitDate = new Date(parsed.visitDate);
  if (!Number.isFinite(visitDate.getTime())) {
    throw new AppError(400, 'Visit date must be a valid date.');
  }
    if (parsed.caseId) {
      const caseRows = await db
        .select()
        .from(schema.humanitarianCases)
        .where(eq(schema.humanitarianCases.id, parsed.caseId))
        .limit(1);
      if (!caseRows[0] || caseRows[0].coordinatorId !== req.user!.id) {
        throw new AppError(403, 'You may only attach field reports to your own cases');
      }
    }

    await db.insert(schema.fieldReports).values({
      coordinatorId: req.user!.id,
      caseId: parsed.caseId ?? null,
      locationId: parsed.locationId,
      visitDate: toDatabaseTimestamp(visitDate),
      summary: parsed.summary,
      assistanceDelivered: parsed.assistanceDelivered || null,
      peopleReached: parsed.peopleReached,
      createdAt: nowUtc(),
    });

    return res.status(201).json({
      success: true,
      message: 'Field activity report recorded',
      data: null,
    });
  }),
);

router.get(
  '/notifications',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const rows = await db
      .select()
      .from(schema.notifications)
      .where(eq(schema.notifications.userId, req.user!.id))
      .orderBy(desc(schema.notifications.createdAt))
      .limit(30);
    return res.json({ success: true, message: 'Notifications loaded', data: rows });
  }),
);

router.patch(
  '/notifications/:id/read',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    await db
      .update(schema.notifications)
      .set({ isRead: true })
      .where(and(eq(schema.notifications.id, Number(req.params.id)), eq(schema.notifications.userId, req.user!.id)));
    return res.json({ success: true, message: 'Notification marked as read', data: null });
  }),
);

router.get('/campaigns', asyncHandler(async (req: AuthenticatedRequest, res) => {
  const rows = await db.select({
    id: schema.campaigns.id,
    slug: schema.campaigns.slug,
    title: schema.campaigns.title,
    category: schema.campaigns.category,
    currency: schema.campaigns.currency,
    status: schema.campaigns.status,
    startDate: schema.campaigns.startDate,
    endDate: schema.campaigns.endDate,
  }).from(schema.campaignAssignments)
    .innerJoin(schema.campaigns, eq(schema.campaignAssignments.campaignId, schema.campaigns.id))
    .where(and(
      eq(schema.campaignAssignments.coordinatorId, req.user!.id),
      isNull(schema.campaignAssignments.endedAt),
      isNull(schema.campaigns.deletedAt),
    ))
    .orderBy(desc(schema.campaigns.updatedAt));
  return res.json({ success: true, message: 'Your assigned campaigns loaded', data: rows });
}));

router.get('/campaigns/:id/impact-reports', asyncHandler(async (req: AuthenticatedRequest, res) => {
  const campaignId = Number(req.params.id);
  if (!Number.isSafeInteger(campaignId) || campaignId < 1) throw new AppError(400, 'Invalid campaign ID');
  const [assignment] = await db.select({ id: schema.campaignAssignments.id })
    .from(schema.campaignAssignments)
    .where(and(
      eq(schema.campaignAssignments.campaignId, campaignId),
      eq(schema.campaignAssignments.coordinatorId, req.user!.id),
      isNull(schema.campaignAssignments.endedAt),
    ))
    .limit(1);
  if (!assignment) throw new AppError(403, 'You may only access reports for campaigns assigned to you');
  const reports = await db.select({
    id: schema.campaignImpactReports.id,
    actualBeneficiariesReached: schema.campaignImpactReports.actualBeneficiariesReached,
    fundsUtilized: schema.campaignImpactReports.fundsUtilized,
    currency: schema.campaignImpactReports.currency,
    activitiesCompleted: schema.campaignImpactReports.activitiesCompleted,
    outcomesAchieved: schema.campaignImpactReports.outcomesAchieved,
    status: schema.campaignImpactReports.status,
    verificationNotes: schema.campaignImpactReports.verificationNotes,
    submittedAt: schema.campaignImpactReports.submittedAt,
    verifiedAt: schema.campaignImpactReports.verifiedAt,
  }).from(schema.campaignImpactReports)
    .where(and(
      eq(schema.campaignImpactReports.campaignId, campaignId),
      eq(schema.campaignImpactReports.coordinatorId, req.user!.id),
    ))
    .orderBy(desc(schema.campaignImpactReports.submittedAt));
  return res.json({ success: true, message: 'Your campaign impact reports loaded', data: reports });
}));

router.post('/campaigns/:id/impact-reports', asyncHandler(async (req: AuthenticatedRequest, res) => {
  const campaignId = Number(req.params.id);
  if (!Number.isSafeInteger(campaignId) || campaignId < 1) throw new AppError(400, 'Invalid campaign ID');
  const parsed = createCampaignImpactReportSchema.parse(req.body);
  const [campaign] = await db.select({
    id: schema.campaigns.id,
    status: schema.campaigns.status,
    currency: schema.campaigns.currency,
  }).from(schema.campaigns)
    .where(and(eq(schema.campaigns.id, campaignId), isNull(schema.campaigns.deletedAt)))
    .limit(1);
  if (!campaign || !['ACTIVE', 'PAUSED', 'COMPLETED'].includes(campaign.status)) {
    throw new AppError(404, 'Campaign is not available for coordinator impact reporting');
  }
  if (parsed.currency !== campaign.currency) {
    throw new AppError(400, 'Impact report funds must use the campaign currency');
  }
  const [assignment] = await db.select({ id: schema.campaignAssignments.id })
    .from(schema.campaignAssignments)
    .where(and(
      eq(schema.campaignAssignments.campaignId, campaignId),
      eq(schema.campaignAssignments.coordinatorId, req.user!.id),
      isNull(schema.campaignAssignments.endedAt),
    ))
    .limit(1);
  if (!assignment) throw new AppError(403, 'Only the currently assigned coordinator may submit campaign reports');
  if (parsed.evidenceMediaId) {
    const [evidence] = await db.select({
      id: schema.mediaFiles.id,
      uploadedBy: schema.mediaFiles.uploadedBy,
      storageScope: schema.mediaFiles.storageScope,
    }).from(schema.mediaFiles)
      .where(eq(schema.mediaFiles.id, parsed.evidenceMediaId))
      .limit(1);
    if (!evidence || evidence.storageScope !== 'PRIVATE_CAMPAIGN_EVIDENCE' ||
      evidence.uploadedBy !== req.user!.id) {
      throw new AppError(403, 'Impact evidence must be privately uploaded by your account for this campaign');
    }
    const [alreadyLinked] = await db.select({ id: schema.campaignImpactReports.id })
      .from(schema.campaignImpactReports)
      .where(eq(schema.campaignImpactReports.evidenceMediaId, evidence.id))
      .limit(1);
    if (alreadyLinked) throw new AppError(409, 'This evidence file is already attached to an impact report');
  }

  const ts = nowUtc();
  await db.insert(schema.campaignImpactReports).values({
    campaignId,
    coordinatorId: req.user!.id,
    actualBeneficiariesReached: parsed.actualBeneficiariesReached,
    fundsUtilized: parsed.fundsUtilized,
    currency: parsed.currency,
    activitiesCompleted: parsed.activitiesCompleted,
    outcomesAchieved: parsed.outcomesAchieved,
    evidenceMediaId: parsed.evidenceMediaId || null,
    status: 'PENDING_REVIEW',
    verificationNotes: null,
    verifiedBy: null,
    submittedAt: ts,
    verifiedAt: null,
  });
  const [report] = await db.select({
    id: schema.campaignImpactReports.id,
  }).from(schema.campaignImpactReports)
    .where(and(
      eq(schema.campaignImpactReports.campaignId, campaignId),
      eq(schema.campaignImpactReports.coordinatorId, req.user!.id),
      eq(schema.campaignImpactReports.submittedAt, ts),
    ))
    .orderBy(desc(schema.campaignImpactReports.id))
    .limit(1);
  if (!report) throw new AppError(500, 'The campaign impact report was not confirmed after submission');
  await writeAuditLog({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    action: 'COORDINATOR_CAMPAIGN_IMPACT_SUBMITTED',
    resourceType: 'campaign_impact_report',
    resourceId: report.id,
    details: {
      campaignId,
      actualBeneficiariesReached: parsed.actualBeneficiariesReached,
      fundsUtilized: parsed.fundsUtilized,
      currency: parsed.currency,
      evidenceAttached: Boolean(parsed.evidenceMediaId),
    },
    ipAddress: req.ip,
  });
  return res.status(201).json({
    success: true,
    message: 'Campaign impact report submitted for independent administrative verification',
    data: { id: report.id, status: 'PENDING_REVIEW' },
  });
}));

export default router;
