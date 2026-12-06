import { and, eq, exists, inArray, isNotNull, or, sql } from 'drizzle-orm';
import { db, schema } from '../database/index';

const successfulTransactionStatuses = ['SUCCESS', 'SUCCEEDED', 'COMPLETED', 'CONFIRMED', 'SETTLED'];

export function hasVerifiedPaymentSource() {
  return or(
    exists(
      db.select({ value: sql<number>`1` })
        .from(schema.externalContributionRecords)
        .where(and(
          eq(schema.externalContributionRecords.donationId, schema.donations.id),
          eq(schema.externalContributionRecords.status, 'VERIFIED'),
        )),
    ),
    exists(
      db.select({ value: sql<number>`1` })
        .from(schema.paymentTransactions)
        .where(and(
          eq(schema.paymentTransactions.donationId, schema.donations.id),
          eq(schema.paymentTransactions.verifiedByWebhook, true),
          inArray(schema.paymentTransactions.status, successfulTransactionStatuses),
        )),
    ),
    exists(
      db.select({ value: sql<number>`1` })
        .from(schema.supportContributions)
        .where(and(
          eq(schema.supportContributions.donationReference, schema.donations.donationReference),
          eq(schema.supportContributions.status, 'VERIFIED'),
        )),
    ),
  );
}

export function verifiedSuccessfulDonationCondition() {
  return and(
    eq(schema.donations.status, 'CONFIRMED'),
    isNotNull(schema.donations.confirmedAt),
    hasVerifiedPaymentSource(),
  );
}

export interface CampaignCurrencyFinance {
  currency: string;
  confirmedAmount: number;
  confirmedCount: number;
  pendingAmount: number;
  pendingCount: number;
  failedAmount: number;
  failedCount: number;
  refundedAmount: number;
  refundedCount: number;
  reversedAmount: number;
  reversedCount: number;
  disputedAmount: number;
  disputedCount: number;
  unverifiedConfirmedAmount: number;
  completedRefundAmount: number;
  paymentTransactions: Array<{ status: string; amount: number; count: number }>;
}

type RawAmount = number | string | null;
type RawDonation = {
  campaignId: number | null;
  currency: string;
  status: string;
  amount: RawAmount;
  count: number | string;
};

function amount(value: RawAmount): number {
  return Number(value || 0);
}

function getBucket(
  buckets: Map<string, CampaignCurrencyFinance>,
  campaignId: number,
  currency: string,
): CampaignCurrencyFinance {
  const key = `${campaignId}:${currency.toUpperCase()}`;
  let bucket = buckets.get(key);
  if (!bucket) {
    bucket = {
      currency: currency.toUpperCase(),
      confirmedAmount: 0,
      confirmedCount: 0,
      pendingAmount: 0,
      pendingCount: 0,
      failedAmount: 0,
      failedCount: 0,
      refundedAmount: 0,
      refundedCount: 0,
      reversedAmount: 0,
      reversedCount: 0,
      disputedAmount: 0,
      disputedCount: 0,
      unverifiedConfirmedAmount: 0,
      completedRefundAmount: 0,
      paymentTransactions: [],
    };
    buckets.set(key, bucket);
  }
  return bucket;
}

export async function getCampaignFinanceSummaries(campaignIds: number[]) {
  const buckets = new Map<string, CampaignCurrencyFinance>();
  const uniqueIds = [...new Set(campaignIds.filter((id) => Number.isSafeInteger(id) && id > 0))];
  if (!uniqueIds.length) return buckets;

  const [donationRows, verifiedRows, refundRows, transactionRows] = await Promise.all([
    db.select({
      campaignId: schema.donations.campaignId,
      currency: schema.donations.currency,
      status: schema.donations.status,
      amount: sql<number>`coalesce(sum(${schema.donations.amount}), 0)`,
      count: sql<number>`count(*)`,
    }).from(schema.donations)
      .where(inArray(schema.donations.campaignId, uniqueIds))
      .groupBy(schema.donations.campaignId, schema.donations.currency, schema.donations.status),
    db.select({
      campaignId: schema.donations.campaignId,
      currency: schema.donations.currency,
      amount: sql<number>`coalesce(sum(${schema.donations.amount}), 0)`,
      count: sql<number>`count(*)`,
    }).from(schema.donations)
      .where(and(
        inArray(schema.donations.campaignId, uniqueIds),
        verifiedSuccessfulDonationCondition(),
      ))
      .groupBy(schema.donations.campaignId, schema.donations.currency),
    db.select({
      campaignId: schema.donations.campaignId,
      currency: schema.refunds.currency,
      amount: sql<number>`coalesce(sum(${schema.refunds.amount}), 0)`,
    }).from(schema.refunds)
      .innerJoin(schema.donations, eq(schema.refunds.donationId, schema.donations.id))
      .where(and(
        inArray(schema.donations.campaignId, uniqueIds),
        eq(schema.refunds.status, 'COMPLETED'),
        verifiedSuccessfulDonationCondition(),
      ))
      .groupBy(schema.donations.campaignId, schema.refunds.currency),
    db.select({
      campaignId: schema.donations.campaignId,
      currency: schema.paymentTransactions.currency,
      status: schema.paymentTransactions.status,
      amount: sql<number>`coalesce(sum(${schema.paymentTransactions.amount}), 0)`,
      count: sql<number>`count(*)`,
    }).from(schema.paymentTransactions)
      .innerJoin(schema.donations, eq(schema.paymentTransactions.donationId, schema.donations.id))
      .where(inArray(schema.donations.campaignId, uniqueIds))
      .groupBy(
        schema.donations.campaignId,
        schema.paymentTransactions.currency,
        schema.paymentTransactions.status,
      ),
  ]);

  const verifiedByKey = new Map<string, { amount: number; count: number }>();
  for (const row of verifiedRows) {
    if (row.campaignId === null) continue;
    verifiedByKey.set(`${Number(row.campaignId)}:${row.currency.toUpperCase()}`, {
      amount: amount(row.amount),
      count: Number(row.count || 0),
    });
  }

  for (const row of donationRows as RawDonation[]) {
    if (row.campaignId === null) continue;
    const bucket = getBucket(buckets, Number(row.campaignId), row.currency);
    const total = amount(row.amount);
    const count = Number(row.count || 0);
    if (['INITIATED', 'PENDING_VERIFICATION', 'PENDING_REVIEW'].includes(row.status)) {
      bucket.pendingAmount += total;
      bucket.pendingCount += count;
    } else if (['FAILED', 'REJECTED'].includes(row.status)) {
      bucket.failedAmount += total;
      bucket.failedCount += count;
    } else if (row.status === 'REFUNDED') {
      bucket.refundedAmount += total;
      bucket.refundedCount += count;
    } else if (row.status === 'REVERSED') {
      bucket.reversedAmount += total;
      bucket.reversedCount += count;
    } else if (row.status === 'DISPUTED') {
      bucket.disputedAmount += total;
      bucket.disputedCount += count;
    } else if (row.status === 'CONFIRMED') {
      const verified = verifiedByKey.get(`${Number(row.campaignId)}:${row.currency.toUpperCase()}`);
      bucket.unverifiedConfirmedAmount += Math.max(0, total - (verified?.amount || 0));
    }
  }

  for (const row of verifiedRows) {
    if (row.campaignId === null) continue;
    const bucket = getBucket(buckets, Number(row.campaignId), row.currency);
    bucket.confirmedAmount = amount(row.amount);
    bucket.confirmedCount = Number(row.count || 0);
  }
  for (const row of refundRows) {
    if (row.campaignId === null) continue;
    getBucket(buckets, Number(row.campaignId), row.currency).completedRefundAmount = amount(row.amount);
  }
  for (const row of transactionRows) {
    if (row.campaignId === null) continue;
    getBucket(buckets, Number(row.campaignId), row.currency).paymentTransactions.push({
      status: row.status,
      amount: amount(row.amount),
      count: Number(row.count || 0),
    });
  }

  for (const bucket of buckets.values()) {
    bucket.confirmedAmount = Math.max(0, bucket.confirmedAmount - bucket.completedRefundAmount);
  }
  return buckets;
}
