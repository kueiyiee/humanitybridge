import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { eq } from 'drizzle-orm';

async function runPublicContentIntegration() {
  const testDirectory = await fs.mkdtemp(path.join(os.tmpdir(), 'humanitybridge-public-content-'));
  process.env.NODE_ENV = 'test';
  process.env.DATABASE_URL = '';
  process.env.USE_MYSQL = 'false';
  process.env.SQLITE_DB_PATH = path.join(testDirectory, 'integration.db');
  process.env.PUBLIC_MEDIA_DIR = path.join(testDirectory, 'public');
  process.env.PRIVATE_STORAGE_DIR = path.join(testDirectory, 'private');
  process.env.SESSION_SECRET = 'public-content-test-session-secret-000000000000';
  process.env.CSRF_SECRET = 'public-content-test-csrf-secret-000000000000';
  process.env.SIGNED_URL_SECRET = 'public-content-test-signed-url-secret-000000000000';
  process.env.MFA_ENCRYPTION_KEY = '1'.repeat(64);
  process.env.ADMIN_BOOTSTRAP_EMAIL = 'admin@humanitybridge.org';
  process.env.ADMIN_BOOTSTRAP_PASSWORD = 'BridgeAdmin#2026';
  process.env.SEED_COORDINATOR_PASSWORD = 'Coordinator#2026';

  const [{ createApiApp }, { seedIfEmpty }, { closeDb, db, schema }] = await Promise.all([
    import('../backend/src/app/app'),
    import('../backend/src/database/seeds/seed'),
    import('../backend/src/database/index'),
  ]);
  const server = createApiApp().listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const baseUrl = `http://127.0.0.1:${address.port}/api/v1`;

  try {
    await seedIfEmpty();

    const firstPageResponse = await fetch(`${baseUrl}/campaigns?page=1&limit=1`);
    assert.equal(firstPageResponse.status, 200);
    const firstPage = await firstPageResponse.json() as {
      data: Array<{ id: number }>;
      meta: { page: number; limit: number; total: number; totalPages: number };
    };
    assert.equal(firstPage.data.length, 1);
    assert.equal(firstPage.meta.page, 1);
    assert.equal(firstPage.meta.limit, 1);
    assert.equal(firstPage.meta.total, 3);
    assert.equal(firstPage.meta.totalPages, 3);

    const activeResponse = await fetch(`${baseUrl}/campaigns?status=ACTIVE`);
    const activeCampaigns = await activeResponse.json() as { meta: { total: number } };
    assert.equal(activeResponse.status, 200);
    assert.equal(activeCampaigns.meta.total, 2);

    const completedResponse = await fetch(`${baseUrl}/campaigns?status=COMPLETED`);
    const completedCampaigns = await completedResponse.json() as { meta: { total: number } };
    assert.equal(completedResponse.status, 200);
    assert.equal(completedCampaigns.meta.total, 1);

    const secondPageResponse = await fetch(`${baseUrl}/campaigns?page=2&limit=1`);
    const secondPage = await secondPageResponse.json() as { data: Array<{ id: number }> };
    assert.equal(secondPageResponse.status, 200);
    assert.notEqual(firstPage.data[0].id, secondPage.data[0].id);

    const caseListResponse = await fetch(`${baseUrl}/cases?page=1&limit=1`);
    const caseList = await caseListResponse.json() as {
      data: Array<{ referenceCode: string }>;
      meta: { total: number; totalPages: number };
    };
    assert.equal(caseListResponse.status, 200);
    assert.equal(caseList.data.length, 1);
    assert.equal(caseList.meta.total, 3);
    assert.equal(caseList.meta.totalPages, 3);

    const storyListResponse = await fetch(`${baseUrl}/stories?page=1&limit=1`);
    const storyList = await storyListResponse.json() as {
      data: unknown[];
      meta: { page: number; limit: number; total: number; totalPages: number };
    };
    assert.equal(storyListResponse.status, 200);
    assert.equal(storyList.meta.page, 1);
    assert.equal(storyList.meta.limit, 1);
    assert.ok(storyList.data.length <= 1);

    for (const route of ['/campaigns?page=0', '/stories?page=0', '/cases?page=0']) {
      const invalidPageResponse = await fetch(`${baseUrl}${route}`);
      assert.equal(invalidPageResponse.status, 400, `${route} should reject invalid pagination`);
    }

    const invalidUrgencyResponse = await fetch(`${baseUrl}/cases?urgency=URGENT`);
    assert.equal(invalidUrgencyResponse.status, 400);
    const invalidSearchResponse = await fetch(`${baseUrl}/campaigns?q=${'x'.repeat(121)}`);
    assert.equal(invalidSearchResponse.status, 400);

    const caseDetailResponse = await fetch(`${baseUrl}/cases/HB-CASE-2026-101`);
    assert.equal(caseDetailResponse.status, 200);
    const caseDetail = await caseDetailResponse.json() as {
      data: { confirmedDonationsUsd: number; distributedAssistanceUsd: number };
    };
    assert.equal(caseDetail.data.confirmedDonationsUsd, 25000);
    assert.equal(caseDetail.data.distributedAssistanceUsd, 18500);

    const [caseDonation] = await db.select({ id: schema.donations.id })
      .from(schema.donations)
      .where(eq(schema.donations.donationReference, 'HB-DON-2026-9004'))
      .limit(1);
    const [adminUser] = await db.select({ id: schema.users.id })
      .from(schema.users)
      .where(eq(schema.users.role, 'PLATFORM_ADMIN'))
      .limit(1);
    assert.ok(caseDonation && adminUser);
    await db.insert(schema.refunds).values({
      donationId: caseDonation.id,
      amount: 1000,
      currency: 'USD',
      reason: 'Integration test partial refund',
      approvedBy: adminUser.id,
      status: 'COMPLETED',
      createdAt: new Date().toISOString(),
    });

    const netCaseResponse = await fetch(`${baseUrl}/cases/HB-CASE-2026-101`);
    const netCase = await netCaseResponse.json() as { data: { confirmedDonationsUsd: number } };
    assert.equal(netCase.data.confirmedDonationsUsd, 24000);
    const netCampaignResponse = await fetch(`${baseUrl}/campaigns/clean-water-solar-hubs-2026`);
    const netCampaign = await netCampaignResponse.json() as { data: { raisedAmount: number } };
    assert.equal(netCampaignResponse.status, 200);
    assert.equal(netCampaign.data.raisedAmount, 24000);

    const campaignResponse = await fetch(`${baseUrl}/campaigns/solar-power-for-community-clinics`);
    assert.equal(campaignResponse.status, 200);
    const campaignBody = JSON.stringify(await campaignResponse.json());
    for (const privateField of ['recentConfirmedDonations', 'donorName', 'donorEmail', 'donationReference']) {
      assert.equal(campaignBody.includes(privateField), false, `Public campaign detail must omit ${privateField}`);
    }
    for (const privateValue of ['Nordic Civic Health Foundation', 'HB-DON-2026-9001']) {
      assert.equal(campaignBody.includes(privateValue), false, `Public campaign detail must omit ${privateValue}`);
    }

    const [campaignToSchedule] = await db.select({ id: schema.campaigns.id })
      .from(schema.campaigns)
      .where(eq(schema.campaigns.slug, 'solar-power-for-community-clinics'))
      .limit(1);
    assert.ok(campaignToSchedule);
    await db.update(schema.campaigns)
      .set({ publicationAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString() })
      .where(eq(schema.campaigns.id, campaignToSchedule.id));

    const afterScheduling = await fetch(`${baseUrl}/campaigns?status=ACTIVE`);
    const visibleActiveCampaigns = await afterScheduling.json() as { meta: { total: number } };
    assert.equal(visibleActiveCampaigns.meta.total, 1);
    const scheduledDetail = await fetch(`${baseUrl}/campaigns/solar-power-for-community-clinics`);
    assert.equal(scheduledDetail.status, 404);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
    await closeDb();
    await fs.rm(testDirectory, { recursive: true, force: true });
  }
}

test('public listings paginate and campaign details protect supporter identities', runPublicContentIntegration);
