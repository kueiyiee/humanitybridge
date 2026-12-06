import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import test from 'node:test';
import { eq } from 'drizzle-orm';

class CookieJar {
  private readonly cookies = new Map<string, string>();
  capture(response: Response) {
    for (const raw of response.headers.getSetCookie()) {
      const [pair] = raw.split(';');
      const index = pair.indexOf('=');
      if (index > 0) this.cookies.set(pair.slice(0, index).trim(), pair.slice(index + 1).trim());
    }
  }
  header() { return [...this.cookies].map(([name, value]) => `${name}=${value}`).join('; '); }
  csrf() { return decodeURIComponent(this.cookies.get('hb_csrf') || ''); }
}

async function runAdminCommunityWorkflow() {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'humanitybridge-admin-community-'));
  process.env.NODE_ENV = 'test';
  process.env.DATABASE_URL = '';
  process.env.USE_MYSQL = 'false';
  process.env.SQLITE_DB_PATH = path.join(directory, 'workflow.db');
  process.env.PUBLIC_MEDIA_DIR = path.join(directory, 'public');
  process.env.PRIVATE_STORAGE_DIR = path.join(directory, 'private');
  process.env.SESSION_SECRET = 'admin-community-test-session-secret-000000000';
  process.env.CSRF_SECRET = 'admin-community-test-csrf-secret-000000000';
  process.env.SIGNED_URL_SECRET = 'admin-community-test-signed-url-secret-000000000';
  process.env.MFA_ENCRYPTION_KEY = '3'.repeat(64);
  process.env.ADMIN_BOOTSTRAP_EMAIL = 'admin@humanitybridge.org';
  process.env.ADMIN_BOOTSTRAP_PASSWORD = 'BridgeAdmin#2026';
  process.env.SEED_COORDINATOR_PASSWORD = 'Coordinator#2026';

  const [{ createApiApp }, { seedIfEmpty }, database, { closeDb }, { nowUtc }] = await Promise.all([
    import('../backend/src/app/app'),
    import('../backend/src/database/seeds/seed'),
    import('../backend/src/database/index'),
    import('../backend/src/database/index'),
    import('../backend/src/database/index'),
  ]);
  let server: Server | undefined;
  try {
    await seedIfEmpty();
    const timestamp = nowUtc();
    const [activeCampaign] = await database.db.select({ id: database.schema.campaigns.id, slug: database.schema.campaigns.slug })
      .from(database.schema.campaigns).where(eq(database.schema.campaigns.status, 'ACTIVE')).limit(1);
    assert.ok(activeCampaign, 'The isolated seed should provide an active public campaign for comment tests.');
    await database.db.insert(database.schema.supportContributions).values({
      referenceCode: 'TEST-WW-1001',
      targetType: 'GENERAL',
      contributionType: 'MONETARY',
      donorName: 'Test Supporter',
      donorEmail: 'supporter@example.test',
      amount: 25,
      currency: 'USD',
      status: 'SUBMITTED',
      createdAt: timestamp,
      updatedAt: timestamp,
    });
    await database.db.insert(database.schema.communityComments).values({
      resourceType: 'STORY',
      authorName: 'Test Commenter',
      authorEmail: 'commenter@example.test',
      commentBody: 'This is a test comment waiting for moderation.',
      status: 'PENDING',
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    const app = createApiApp();
    server = app.listen(0, '127.0.0.1');
    await new Promise<void>((resolve) => server?.once('listening', resolve));
    const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1`;
    assert.equal((await fetch(`${baseUrl}/admin/support-contributions`)).status, 401);
    assert.equal((await fetch(`${baseUrl}/admin/community-comments`)).status, 401);

    const login = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: process.env.ADMIN_BOOTSTRAP_EMAIL, password: process.env.ADMIN_BOOTSTRAP_PASSWORD }),
    });
    assert.equal(login.status, 200);
    const jar = new CookieJar();
    jar.capture(login);

    const supportResponse = await fetch(`${baseUrl}/admin/support-contributions?status=SUBMITTED&page=1`, { headers: { Cookie: jar.header() } });
    assert.equal(supportResponse.status, 200);
    const support = await supportResponse.json() as { data: { items: Array<{ referenceCode: string }>; total: number; statusCounts: Record<string, number> } };
    assert.equal(support.data.total, 1);
    assert.equal(support.data.items[0].referenceCode, 'TEST-WW-1001');
    assert.equal(support.data.statusCounts.SUBMITTED, 1);
    const today = new Date().toISOString().slice(0, 10);
    const searchedSupportResponse = await fetch(`${baseUrl}/admin/support-contributions?q=TEST-WW&from=${today}&to=${today}`, { headers: { Cookie: jar.header() } });
    const searchedSupport = await searchedSupportResponse.json() as { data: { items: unknown[]; total: number } };
    assert.equal(searchedSupportResponse.status, 200);
    assert.equal(searchedSupport.data.total, 1, 'Reference search and date filters should return matching submissions.');
    const supportSecondPage = await fetch(`${baseUrl}/admin/support-contributions?page=2&pageSize=1`, { headers: { Cookie: jar.header() } });
    assert.equal(((await supportSecondPage.json()) as { data: { items: unknown[] } }).data.items.length, 0);

    const commentResponse = await fetch(`${baseUrl}/admin/community-comments?status=PENDING`, { headers: { Cookie: jar.header() } });
    assert.equal(commentResponse.status, 200);
    const comments = await commentResponse.json() as { data: { items: Array<{ id: number; status: string }>; total: number } };
    assert.equal(comments.data.total, 1);
    assert.equal(comments.data.items[0].status, 'PENDING');
    const commentSearchResponse = await fetch(`${baseUrl}/admin/community-comments?q=Test+Commenter&from=${today}&to=${today}`, { headers: { Cookie: jar.header() } });
    const searchedComments = await commentSearchResponse.json() as { data: { total: number } };
    assert.equal(commentSearchResponse.status, 200);
    assert.equal(searchedComments.data.total, 1, 'Comment search and date filters should return matching records.');

    const publicBeforeApproval = await fetch(`${baseUrl}/public/comments/CAMPAIGN/${activeCampaign.slug}`);
    assert.equal(publicBeforeApproval.status, 200);
    assert.equal(((await publicBeforeApproval.json()) as { data: unknown[] }).data.length, 0);
    const publicSubmission = await fetch(`${baseUrl}/public/comments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': 'test-public-comment-001' },
      body: JSON.stringify({
        resourceType: 'CAMPAIGN', resourceIdentifier: activeCampaign.slug,
        authorName: 'Public Visitor', authorEmail: 'visitor@example.test',
        isAnonymous: false, commentBody: 'This community story deserves recognition.',
      }),
    });
    assert.equal(publicSubmission.status, 201);
    const publicCreated = await publicSubmission.json() as { data: { status: string } };
    assert.equal(publicCreated.data.status, 'PENDING');
    const pendingPublicComment = await database.db.select({ id: database.schema.communityComments.id })
      .from(database.schema.communityComments).where(eq(database.schema.communityComments.authorName, 'Public Visitor')).limit(1);
    const commentId = pendingPublicComment[0].id;

    const moderate = await fetch(`${baseUrl}/admin/community-comments/${commentId}/moderation`, {
      method: 'PATCH',
      headers: { Cookie: jar.header(), 'Content-Type': 'application/json', 'X-CSRF-Token': jar.csrf() },
      body: JSON.stringify({ decision: 'APPROVED', moderationNotes: 'Reviewed for public safety.' }),
    });
    assert.equal(moderate.status, 200);
    const approvedList = await fetch(`${baseUrl}/admin/community-comments?status=APPROVED`, { headers: { Cookie: jar.header() } });
    const approved = await approvedList.json() as { data: { items: Array<{ status: string }> } };
    assert.equal(approved.data.items[0]?.status, 'APPROVED');
    const publicAfterApproval = await fetch(`${baseUrl}/public/comments/CAMPAIGN/${activeCampaign.slug}`);
    const publiclyVisible = await publicAfterApproval.json() as { data: Array<{ authorName: string; commentBody: string }> };
    assert.ok(publiclyVisible.data.some((item) => item.authorName === 'Public Visitor' && item.commentBody === 'This community story deserves recognition.'));

    const unsafeVerify = await fetch(`${baseUrl}/admin/support-contributions/1/review`, {
      method: 'PATCH',
      headers: { Cookie: jar.header(), 'Content-Type': 'application/json', 'X-CSRF-Token': jar.csrf() },
      body: JSON.stringify({ decision: 'VERIFIED', reviewNotes: 'Check test donation.' }),
    });
    assert.equal(unsafeVerify.status, 409, 'A form without an associated verified ledger donation must not be financially verified.');
  } finally {
    if (server) await new Promise<void>((resolve, reject) => server!.close((error) => error ? reject(error) : resolve()));
    await closeDb();
    await fs.rm(directory, { recursive: true, force: true });
  }
}

test('well-wisher listings, private access controls and comment moderation use persisted records', { timeout: 60_000 }, runAdminCommunityWorkflow);
