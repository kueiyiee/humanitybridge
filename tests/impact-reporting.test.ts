import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

async function runImpactReportingIntegration() {
  const testDirectory = await fs.mkdtemp(path.join(os.tmpdir(), 'humanitybridge-impact-report-'));
  process.env.NODE_ENV = 'test';
  process.env.DATABASE_URL = '';
  process.env.USE_MYSQL = 'false';
  process.env.SQLITE_DB_PATH = path.join(testDirectory, 'impact.db');
  process.env.PUBLIC_MEDIA_DIR = path.join(testDirectory, 'public');
  process.env.PRIVATE_STORAGE_DIR = path.join(testDirectory, 'private');
  process.env.SESSION_SECRET = 'impact-report-test-session-secret-000000000000';
  process.env.CSRF_SECRET = 'impact-report-test-csrf-secret-000000000000';
  process.env.SIGNED_URL_SECRET = 'impact-report-test-signed-url-secret-000000000000';
  process.env.MFA_ENCRYPTION_KEY = '3'.repeat(64);
  process.env.ADMIN_BOOTSTRAP_EMAIL = 'impact-admin@humanitybridge.org';
  process.env.ADMIN_BOOTSTRAP_PASSWORD = 'ImpactAdmin#2026';
  process.env.SEED_COORDINATOR_PASSWORD = 'Coordinator#2026';

  const [{ createApiApp }, { seedIfEmpty }, { closeDb, db, schema }, { invalidateImpactSummaryCache }] = await Promise.all([
    import('../backend/src/app/app'),
    import('../backend/src/database/seeds/seed'),
    import('../backend/src/database/index'),
    import('../backend/src/services/impactReporting'),
  ]);
  let server: ReturnType<ReturnType<typeof createApiApp>['listen']> | undefined;
  try {
    await seedIfEmpty();
    const createdAt = new Date().toISOString();
    await db.insert(schema.donations).values([
      {
        donationReference: 'HB-IMPACT-EUR-VERIFIED', campaignId: null, caseId: null,
        amount: 123.45, currency: 'EUR', donorName: 'Private fixture', donorEmail: 'private@example.test',
        isAnonymous: true, status: 'CONFIRMED', paymentChannel: 'TEST', confirmedAt: createdAt, createdAt,
      },
      {
        donationReference: 'HB-IMPACT-USD-UNVERIFIED', campaignId: null, caseId: null,
        amount: 9876, currency: 'USD', donorName: 'Private fixture', donorEmail: 'private@example.test',
        isAnonymous: true, status: 'CONFIRMED', paymentChannel: 'TEST', confirmedAt: createdAt, createdAt,
      },
      {
        donationReference: 'HB-IMPACT-USD-PENDING', campaignId: null, caseId: null,
        amount: 5432, currency: 'USD', donorName: 'Private fixture', donorEmail: 'private@example.test',
        isAnonymous: true, status: 'PENDING_VERIFICATION', paymentChannel: 'TEST', confirmedAt: null, createdAt,
      },
      {
        donationReference: 'HB-IMPACT-GBP-VERIFIED', campaignId: null, caseId: null,
        amount: 78.9, currency: 'GBP', donorName: 'Private fixture', donorEmail: 'private@example.test',
        isAnonymous: true, status: 'CONFIRMED', paymentChannel: 'TEST', confirmedAt: createdAt, createdAt,
      },
    ]);
    const addedDonations = await db.select().from(schema.donations);
    const eurDonation = addedDonations.find((row) => row.donationReference === 'HB-IMPACT-EUR-VERIFIED');
    assert.ok(eurDonation);
    const supportDonation = addedDonations.find((row) => row.donationReference === 'HB-IMPACT-GBP-VERIFIED');
    assert.ok(supportDonation);
    await db.insert(schema.supportContributions).values({
      referenceCode: 'HB-SUPPORT-IMPACT-GBP', targetType: 'GENERAL', contributionType: 'MONETARY',
      donorName: 'Private fixture', donorEmail: 'private@example.test', amount: 78.9, currency: 'GBP',
      paymentMethod: 'BANK_TRANSFER', paymentProvider: 'TEST', paymentReference: 'HB-IMPACT-SUPPORT-GBP',
      paymentDate: createdAt, status: 'VERIFIED', donationReference: supportDonation.donationReference,
      reviewedAt: createdAt, createdAt, updatedAt: createdAt,
    });
    await db.insert(schema.paymentTransactions).values({
      donationId: eurDonation.id, provider: 'TEST', providerReference: 'HB-IMPACT-TX-EUR',
      amount: 123.45, currency: 'EUR', status: 'SETTLED', verifiedByWebhook: true, createdAt,
    });
    const app = createApiApp();
    server = app.listen(0, '127.0.0.1');
    await new Promise<void>((resolve) => server?.once('listening', resolve));
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    invalidateImpactSummaryCache();
    const response = await fetch(`http://127.0.0.1:${address.port}/api/v1/public/impact/summary?period=all`);
    assert.equal(response.status, 200);
    const payload = await response.json() as { data: {
      verifiedPublicCases: number;
      activeCampaigns: number;
      reportingStatus: string;
      financialSummary: {
        confirmedDonationsUsd: number;
        confirmedDonationCount: number;
        confirmedContributionCount: number;
        confirmedDonationsByCurrency: Array<{ currency: string; amount: number; count: number }>;
      };
    } };
    assert.equal(payload.data.reportingStatus, 'AVAILABLE');
    assert.ok(payload.data.verifiedPublicCases >= 3, 'Published, consent-cleared and independently verified cases should be counted');
    assert.ok(payload.data.activeCampaigns >= 1, 'Active public campaigns should be counted');
    const eur = payload.data.financialSummary.confirmedDonationsByCurrency.find((row) => row.currency === 'EUR');
    assert.deepEqual(eur, { currency: 'EUR', amount: 123.45, count: 1 });
    const gbp = payload.data.financialSummary.confirmedDonationsByCurrency.find((row) => row.currency === 'GBP');
    assert.deepEqual(gbp, { currency: 'GBP', amount: 78.9, count: 1 });
    assert.equal(payload.data.financialSummary.confirmedDonationCount, 4, 'The confirmed USD seed records should be counted');
    assert.equal(payload.data.financialSummary.confirmedDonationsUsd, 73150);
    assert.equal(payload.data.financialSummary.confirmedContributionCount, 6);
    const serialized = JSON.stringify(payload.data);
    assert.equal(serialized.includes('donorName'), false);
    assert.equal(serialized.includes('donorEmail'), false);
    assert.equal(serialized.includes('privateContact'), false);
    assert.equal(serialized.includes('Private fixture'), false);
  } finally {
    if (server) await new Promise<void>((resolve, reject) => server!.close((error) => error ? reject(error) : resolve()));
    await closeDb();
    await fs.rm(testDirectory, { recursive: true, force: true });
  }
}

test('public impact reporting requires verified payment evidence and keeps currencies separate', { timeout: 60_000 }, runImpactReportingIntegration);
