import { z } from 'zod';
import { SUPPORTED_CAMPAIGN_CURRENCIES, URGENCY_LEVELS } from '../types/index';

export const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  mfaCode: z.string().trim().optional(),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
});

export const resetPasswordSchema = z.object({
  token: z.string().trim().min(16, 'Invalid reset token'),
  password: z
    .string()
    .min(12, 'Password must be at least 12 characters'),
  confirmPassword: z.string().trim(),
}).refine((values) => values.password === values.confirmPassword, {
  message: 'Password confirmation does not match',
  path: ['confirmPassword'],
});

export const createCaseSchema = z.object({
  title: z.string().trim().min(6, 'Case title must be at least 6 characters').max(180),
  categoryId: z.coerce.number().int().positive('Select a valid assistance category'),
  locationId: z.coerce.number().int().positive('Select a community region'),
  publicSummary: z.string().trim().min(25, 'Provide a dignified summary without private contact details').max(2000),
  affectedCount: z.coerce.number().int().min(1).max(10000),
  urgencyLevel: z.enum(URGENCY_LEVELS),
  assistanceNeeded: z.string().trim().min(10, 'Describe the specific assistance required').max(1500),
  estimatedCostUsd: z.coerce.number().min(0).max(1000000).optional(),
  isChildRelated: z.boolean().default(false),
  guardianConsentObtained: z.boolean().default(false),
  beneficiaryConsentObtained: z.boolean().default(false),
  beneficiaryFullName: z.string().trim().min(2, 'Beneficiary full name is required').max(120),
  beneficiaryAgeBand: z.enum(['UNDER_18', '18_24', '25_59', '60_PLUS', 'UNKNOWN']).default('UNKNOWN'),
  beneficiaryGender: z.enum(['FEMALE', 'MALE', 'OTHER', 'PREFER_NOT_TO_SAY', 'UNKNOWN']).default('UNKNOWN'),
  householdSize: z.coerce.number().int().min(1).max(1000),
  beneficiaryPreferredLanguage: z.string().trim().max(60).optional(),
  beneficiaryNeedsNotes: z.string().trim().max(1000).optional(),
  privateContactName: z.string().trim().min(2, 'Private contact name required for internal verification').max(120),
  privateContactPhone: z.string().trim().min(5, 'Private contact phone/channel required').max(60),
  privateLocationNotes: z.string().trim().min(5, 'General internal verification notes required').max(500),
  evidenceMediaId: z.coerce.number().int().positive().optional(),
  saveAsDraft: z.boolean().default(false),
});

export const createStorySchema = z.object({
  title: z.string().trim().min(6, 'Story title must be at least 6 characters').max(200),
  slug: z.string().trim().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use a lowercase URL slug with hyphen-separated words').max(180).optional(),
  categoryId: z.coerce.number().int().positive('Select a story category'),
  regionName: z.string().trim().min(2, 'Specify general community or region').max(120),
  countryName: z.string().trim().max(120).optional(),
  stateRegionName: z.string().trim().max(120).optional(),
  communityName: z.string().trim().max(120).optional(),
  excerpt: z.string().trim().min(20, 'Short introduction must be at least 20 characters').max(400),
  body: z.string().trim().min(80, 'Story narrative must be at least 80 characters').max(200000),
  tags: z.array(z.string().trim().min(2).max(40)).max(12).optional(),
  isFeatured: z.boolean().default(false),
  internalEditorialNotes: z.string().trim().max(4000).optional(),
  coverImageUrl: z.string().trim().optional(),
  coverAltText: z.string().trim().min(10, 'Image descriptions must be meaningful (at least 10 characters)').max(255).optional(),
  anonymousPublication: z.boolean().default(false),
  consentStory: z.boolean().default(false),
  consentMedia: z.boolean().default(false),
  consentIdentity: z.boolean().default(false),
  isMinorSubject: z.boolean().default(false),
  guardianConsentRecorded: z.boolean().default(false),
  consentReference: z.string().trim().min(3).max(180).optional(),
  consentEvidenceMediaId: z.coerce.number().int().positive().optional(),
  consentExpiresAt: z.string().trim().max(40).optional(),
  saveAsDraft: z.boolean().default(false),
});

export const createAssistanceRequestSchema = z.object({
  caseId: z.coerce.number().int().positive('Select an existing humanitarian case'),
  supportType: z.string().trim().min(3, 'Specify support type').max(120),
  requestedAmountUsd: z.coerce.number().min(0).max(500000),
  justification: z.string().trim().min(20, 'Provide clear justification for assistance').max(2000),
});

export const createFieldReportSchema = z.object({
  caseId: z.coerce.number().int().positive().optional(),
  locationId: z.coerce.number().int().positive('Select community region'),
  visitDate: z.string().trim().min(8, 'Visit date is required'),
  summary: z.string().trim().min(20, 'Provide detailed visit summary').max(3000),
  assistanceDelivered: z.string().trim().max(1500).optional(),
  peopleReached: z.coerce.number().int().min(0).max(50000),
});

const campaignFields = {
  title: z.string().trim().min(6, 'Campaign title is required').max(180),
  slug: z.string().trim().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use a lowercase URL slug with hyphen-separated words').max(180).optional(),
  category: z.string().trim().min(2).max(80),
  summary: z.string().trim().min(20, 'Campaign summary is required').max(500),
  description: z.string().trim().min(50, 'Detailed campaign description is required').max(10000),
  objectives: z.string().trim().min(20, 'Describe the campaign objectives').max(5000),
  targetAmount: z.coerce.number().positive('Funding target must be greater than zero').max(999999999999.99),
  currency: z.enum(SUPPORTED_CAMPAIGN_CURRENCIES),
  beneficiaryTarget: z.coerce.number().int().positive().max(10000000),
  expectedImpact: z.string().trim().min(20).max(4000),
  location: z.string().trim().min(2).max(180),
  coverMediaId: z.coerce.number().int().positive().optional(),
  coverAltText: z.string().trim().min(10).max(255).optional(),
  gallery: z.array(z.object({
    mediaId: z.coerce.number().int().positive(),
    altText: z.string().trim().min(10).max(255),
  })).max(12),
  startDate: z.string().trim().min(8),
  endDate: z.string().trim().min(8),
  publicationAt: z.string().trim().min(8).optional(),
  timezone: z.string().trim().min(1).max(64),
  linkedCaseIds: z.array(z.coerce.number().int().positive()).optional(),
  coordinatorId: z.coerce.number().int().positive().optional(),
  reviewerId: z.coerce.number().int().positive().optional(),
  assignmentReason: z.string().trim().max(1500).optional(),
  internalNotes: z.string().trim().max(4000).optional(),
};

function validateCampaignDates(
  campaign: {
    startDate: string;
    endDate: string;
    publicationAt?: string;
    timezone: string;
    coordinatorId?: number;
    assignmentReason?: string;
  },
  context: z.RefinementCtx,
) {
  const start = Date.parse(campaign.startDate);
  const end = Date.parse(campaign.endDate);
  const publication = campaign.publicationAt ? Date.parse(campaign.publicationAt) : undefined;
  if (!Number.isFinite(start)) {
    context.addIssue({ code: 'custom', path: ['startDate'], message: 'Enter a valid campaign start date' });
  }
  if (!Number.isFinite(end)) {
    context.addIssue({ code: 'custom', path: ['endDate'], message: 'Enter a valid campaign end date' });
  } else if (Number.isFinite(start) && end <= start) {
    context.addIssue({ code: 'custom', path: ['endDate'], message: 'End date must be after the start date' });
  }
  if (campaign.publicationAt && !Number.isFinite(publication)) {
    context.addIssue({ code: 'custom', path: ['publicationAt'], message: 'Enter a valid publication date' });
  } else if (publication !== undefined && Number.isFinite(start) && publication < start) {
    context.addIssue({ code: 'custom', path: ['publicationAt'], message: 'Publication date cannot be before the campaign start date' });
  }
  try {
    new Intl.DateTimeFormat('en', { timeZone: campaign.timezone }).format(new Date());
  } catch {
    context.addIssue({ code: 'custom', path: ['timezone'], message: 'Select a valid IANA time zone' });
  }
  if (campaign.coordinatorId && (campaign.assignmentReason?.length || 0) < 8) {
    context.addIssue({ code: 'custom', path: ['assignmentReason'], message: 'Provide a reason for coordinator assignment' });
  }
}

const campaignFieldsSchema = z.object(campaignFields);
export const createCampaignSchema = campaignFieldsSchema.extend({
  currency: campaignFields.currency.default('USD'),
  gallery: campaignFields.gallery.default([]),
  timezone: campaignFields.timezone.default('Africa/Juba'),
}).superRefine(validateCampaignDates);
export const updateCampaignSchema = campaignFieldsSchema.partial();

export const createCampaignImpactReportSchema = z.object({
  actualBeneficiariesReached: z.coerce.number().int().min(0).max(10000000),
  fundsUtilized: z.coerce.number().min(0).max(999999999999.99),
  currency: z.enum(SUPPORTED_CAMPAIGN_CURRENCIES),
  activitiesCompleted: z.string().trim().min(20).max(5000),
  outcomesAchieved: z.string().trim().min(20).max(5000),
  evidenceMediaId: z.coerce.number().int().positive().optional(),
});

export const createDonationSchema = z.object({
  campaignId: z.coerce.number().int().positive().optional(),
  caseReference: z.string().trim().optional(),
  amount: z.coerce.number().min(2, 'Minimum contribution is $2').max(250000),
  currency: z.string().trim().length(3).default('USD'),
  donorName: z.string().trim().min(2, 'Donor name or alias is required').max(120),
  donorEmail: z.string().trim().email('Valid email required for receipt'),
  isAnonymous: z.boolean().default(false),
  dedicationNote: z.string().trim().max(300).optional(),
  paymentChannel: z.enum(['SANDBOX_CARD', 'SANDBOX_MOBILE_MONEY', 'SANDBOX_BANK_TRANSFER']).default('SANDBOX_CARD'),
});

export const volunteerApplicationSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email(),
  phone: z.string().trim().min(5).max(40),
  region: z.string().trim().min(2).max(120),
  skills: z.string().trim().min(5).max(500),
  availability: z.string().trim().min(3).max(200),
  motivation: z.string().trim().min(20).max(2000),
  country: z.string().trim().min(2).max(120).optional(),
  areasOfInterest: z.string().trim().min(3).max(500).optional(),
  experience: z.string().trim().max(2000).optional(),
  consent: z.boolean().optional(),
});

export const partnershipEnquirySchema = z.object({
  organizationName: z.string().trim().min(2).max(160),
  contactName: z.string().trim().min(2).max(120),
  email: z.string().trim().email(),
  phone: z.string().trim().min(5).max(40).optional(),
  country: z.string().trim().min(2).max(120).optional(),
  organizationType: z.enum(['NGO', 'FOUNDATION', 'CORPORATE', 'INSTITUTION', 'COMMUNITY_GROUP']),
  region: z.string().trim().min(2).max(120),
  proposalSummary: z.string().trim().min(20).max(2500),
  partnershipCategory: z.string().trim().max(120).optional(),
  expectedContribution: z.string().trim().max(2000).optional(),
});

export const contactMessageSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email(),
  phone: z.string().trim().min(5).max(40).optional().or(z.literal('')),
  subject: z.string().trim().min(4).max(180),
  message: z.string().trim().min(15).max(3000),
  category: z.enum([
    'GENERAL_CONTACT',
    'VOLUNTEER_APPLICATION',
    'PARTNERSHIP_PROPOSAL',
    'PROGRAMME_INQUIRY',
    'SUPPORT_REQUEST',
    'OTHER',
  ]).optional(),
});

const publicSupportBaseSchema = z.object({
  targetType: z.enum(['GENERAL', 'STORY', 'CASE', 'CAMPAIGN']),
  targetIdentifier: z.string().trim().max(180).optional(),
  donorName: z.string().trim().min(2).max(120),
  donorEmail: z.string().trim().email().max(255),
  donorPhone: z.string().trim().max(48).optional(),
  isAnonymous: z.preprocess((value) => value === true || value === 'true', z.boolean()).default(false),
  message: z.string().trim().max(1000).optional(),
});

const optionalPositiveAmount = z.preprocess(
  (value) => value === '' || value === undefined ? undefined : value,
  z.coerce.number().positive().max(999999999999.99).optional(),
);

const optionalDate = z.preprocess(
  (value) => value === '' || value === undefined ? undefined : value,
  z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
    const date = new Date(`${value}T00:00:00Z`);
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
  }).optional(),
);

export const publicSupportContributionSchema = z.discriminatedUnion('contributionType', [
  publicSupportBaseSchema.extend({
    contributionType: z.literal('MONETARY'),
    amount: z.coerce.number().positive().max(999999999999.99),
    currency: z.string().trim().regex(/^[A-Za-z]{3}$/).transform((value) => value.toUpperCase()),
    paymentMethod: z.enum(['BANK_TRANSFER', 'MOBILE_MONEY', 'OTHER_EXTERNAL']),
    paymentProvider: z.string().trim().min(2).max(120),
    paymentReference: z.string().trim().min(4).max(120),
    paymentDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
      const date = new Date(`${value}T00:00:00Z`);
      return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
    }),
  }),
  publicSupportBaseSchema.extend({
    contributionType: z.literal('IN_KIND'),
    itemType: z.enum([
      'FOOD',
      'CLOTHING',
      'MEDICAL_SUPPLIES',
      'EDUCATIONAL_MATERIALS',
      'EQUIPMENT',
      'PROFESSIONAL_SERVICES',
      'OTHER',
    ]),
    itemDescription: z.string().trim().min(5).max(2000),
    quantity: z.string().trim().min(1).max(80),
    estimatedValue: optionalPositiveAmount,
    estimatedValueCurrency: z.preprocess(
      (value) => value === '' || value === undefined ? undefined : value,
      z.string().trim().regex(/^[A-Za-z]{3}$/).transform((value) => value.toUpperCase()).optional(),
    ),
    deliveryMethod: z.string().trim().max(160).optional(),
    expectedDeliveryDate: optionalDate,
  }),
]).superRefine((value, context) => {
  if (value.targetType !== 'GENERAL' && !value.targetIdentifier) {
    context.addIssue({
      code: 'custom',
      path: ['targetIdentifier'],
      message: 'Select the published story, case, or campaign receiving this support.',
    });
  }
});

export const publicCommunityCommentSchema = z.object({
  resourceType: z.enum(['STORY', 'CASE', 'CAMPAIGN']),
  resourceIdentifier: z.string().trim().min(1).max(180),
  authorName: z.string().trim().min(2).max(120),
  authorEmail: z.string().trim().email().max(255),
  isAnonymous: z.preprocess((value) => value === true || value === 'true', z.boolean()).default(false),
  commentBody: z.string().trim().min(3).max(1200),
});

export const supportContributionReviewSchema = z.object({
  decision: z.enum([
    'UNDER_REVIEW',
    'ADDITIONAL_INFO_REQUIRED',
    'VERIFIED',
    'REJECTED',
    'DISPUTED',
    'RECEIVED',
  ]),
  reviewNotes: z.string().trim().min(8).max(2000),
});

export const communityCommentModerationSchema = z.object({
  decision: z.enum(['PENDING', 'APPROVED', 'REJECTED', 'HIDDEN', 'REMOVED']),
  moderationNotes: z.string().trim().max(1000).optional(),
}).superRefine((value, context) => {
  if (['REJECTED', 'REMOVED'].includes(value.decision) && (value.moderationNotes || '').length < 8) {
    context.addIssue({
      code: 'custom',
      path: ['moderationNotes'],
      message: 'Provide a moderation reason of at least eight characters.',
    });
  }
});

export const safeguardingReportSchema = z.object({
  subjectType: z.enum(['CASE', 'STORY', 'USER', 'PRIVACY_CONCERN', 'CHILD_SAFEGUARDING']),
  referenceCode: z.string().trim().max(80).optional(),
  severity: z.enum(['MEDIUM', 'HIGH', 'CRITICAL']),
  description: z.string().trim().min(20).max(3000),
  reporterEmail: z.string().trim().email().optional().or(z.literal('')),
});
