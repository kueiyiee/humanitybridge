import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import test from 'node:test';
import { eq } from 'drizzle-orm';

test('campaign drafts support audited create, read, update and delete operations', { timeout: 180_000 }, async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'humanitybridge-campaign-crud-'));
  process.env.NODE_ENV = 'test';
  process.env.DATABASE_URL = '';
  process.env.USE_MYSQL = 'false';
  process.env.SQLITE_DB_PATH = path.join(directory, 'campaigns.db');
  process.env.PUBLIC_MEDIA_DIR = path.join(directory, 'public');
  process.env.PRIVATE_STORAGE_DIR = path.join(directory, 'private');
  process.env.SESSION_SECRET = 'campaign-crud-test-session-secret-00000000';
  process.env.CSRF_SECRET = 'campaign-crud-test-csrf-secret-00000000';
  process.env.SIGNED_URL_SECRET = 'campaign-crud-test-signed-url-secret-00000000';
  process.env.MFA_ENCRYPTION_KEY = '6'.repeat(64);
  process.env.ADMIN_BOOTSTRAP_EMAIL = 'admin@humanitybridge.org';
  process.env.ADMIN_BOOTSTRAP_PASSWORD = 'BridgeAdmin#2026';
  process.env.SEED_COORDINATOR_PASSWORD = 'Coordinator#2026';

  const [{ createApiApp }, { seedIfEmpty }, database] = await Promise.all([
    import('../backend/src/app/app'),
    import('../backend/src/database/seeds/seed'),
    import('../backend/src/database/index'),
  ]);
  let server: Server | undefined;
  try {
    await seedIfEmpty();
    server = createApiApp().listen(0, '127.0.0.1');
    await new Promise<void>((resolve) => server?.once('listening', resolve));
    const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1`;
    const login = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: process.env.ADMIN_BOOTSTRAP_EMAIL,
        password: process.env.ADMIN_BOOTSTRAP_PASSWORD,
      }),
    });
    assert.equal(login.status, 200);
    const cookies = new Map<string, string>();
    for (const raw of login.headers.getSetCookie()) {
      const [pair] = raw.split(';');
      const separator = pair.indexOf('=');
      if (separator > 0) cookies.set(pair.slice(0, separator), pair.slice(separator + 1));
    }
    const cookieHeader = [...cookies].map(([name, value]) => `${name}=${value}`).join('; ');
    const mutationHeaders = {
      Cookie: cookieHeader,
      'Content-Type': 'application/json',
      'X-CSRF-Token': decodeURIComponent(cookies.get('hb_csrf') || ''),
    };
    const unique = Date.now();
    const slug = `crud-campaign-${unique}`;
    const campaignInput = {
      title: `CRUD Campaign ${unique}`,
      slug,
      category: 'Emergency Response',
      summary: 'A campaign draft for verifying every CRUD operation.',
      description: 'This campaign record verifies draft creation, reading, updating, and safe deletion.',
      objectives: 'Test all administrative campaign draft operations.',
      targetAmount: 1000,
      currency: 'USD',
      beneficiaryTarget: 25,
      expectedImpact: 'Verify the campaign workflow without publishing a real campaign.',
      location: 'Test region',
      startDate: new Date(Date.now() - 60_000).toISOString(),
      endDate: new Date(Date.now() + 86_400_000).toISOString(),
    };

    const create = await fetch(`${baseUrl}/admin/campaigns`, {
      method: 'POST',
      headers: mutationHeaders,
      body: JSON.stringify(campaignInput),
    });
    assert.equal(create.status, 201);
    const created = await create.json() as { data: { id: number; status: string } };
    assert.equal(created.data.status, 'DRAFT');

    const list = await fetch(`${baseUrl}/admin/campaigns?q=${encodeURIComponent(campaignInput.title)}`, {
      headers: { Cookie: cookieHeader },
    });
    assert.equal(list.status, 200);
    const listed = await list.json() as { data: Array<{ id: number }> };
    assert.ok(listed.data.some((campaign) => campaign.id === created.data.id));

    const update = await fetch(`${baseUrl}/admin/campaigns/${created.data.id}`, {
      method: 'PATCH',
      headers: mutationHeaders,
      body: JSON.stringify({ internalNotes: 'Updated CRUD test notes.' }),
    });
    assert.equal(update.status, 200);
    const [updated] = await database.db.select({ internalNotes: database.schema.campaigns.internalNotes })
      .from(database.schema.campaigns)
      .where(eq(database.schema.campaigns.id, created.data.id));
    assert.equal(updated.internalNotes, 'Updated CRUD test notes.');

    const remove = await fetch(`${baseUrl}/admin/campaigns/${created.data.id}`, {
      method: 'DELETE',
      headers: mutationHeaders,
    });
    assert.equal(remove.status, 200, await remove.clone().text());
    const [deleted] = await database.db.select({ deletedAt: database.schema.campaigns.deletedAt })
      .from(database.schema.campaigns)
      .where(eq(database.schema.campaigns.id, created.data.id));
    assert.ok(deleted.deletedAt);
    const auditEntries = await database.db.select({ action: database.schema.auditLogs.action })
      .from(database.schema.auditLogs)
      .where(eq(database.schema.auditLogs.resourceId, String(created.data.id)));
    assert.ok(auditEntries.some((entry) => entry.action === 'ADMIN_CAMPAIGN_DELETED'));

    const activeCreate = await fetch(`${baseUrl}/admin/campaigns`, {
      method: 'POST',
      headers: mutationHeaders,
      body: JSON.stringify({ ...campaignInput, title: `Protected Campaign ${unique}`, slug: `protected-campaign-${unique}` }),
    });
    assert.equal(activeCreate.status, 201);
    const active = await activeCreate.json() as { data: { id: number } };
    await database.db.update(database.schema.campaigns).set({ status: 'ACTIVE' })
      .where(eq(database.schema.campaigns.id, active.data.id));
    const protectedDelete = await fetch(`${baseUrl}/admin/campaigns/${active.data.id}`, {
      method: 'DELETE',
      headers: mutationHeaders,
    });
    assert.equal(protectedDelete.status, 409);
  } finally {
    if (server) await new Promise<void>((resolve, reject) =>
      server!.close((error) => error ? reject(error) : resolve()));
    await database.closeDb();
    await fs.rm(directory, { recursive: true, force: true });
  }
});
