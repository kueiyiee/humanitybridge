import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import test from 'node:test';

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

async function runContentLifecycle() {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'humanitybridge-content-studio-'));
  process.env.NODE_ENV = 'test';
  process.env.DATABASE_URL = '';
  process.env.USE_MYSQL = 'false';
  process.env.SQLITE_DB_PATH = path.join(directory, 'content.db');
  process.env.PUBLIC_MEDIA_DIR = path.join(directory, 'public');
  process.env.PRIVATE_STORAGE_DIR = path.join(directory, 'private');
  process.env.SESSION_SECRET = 'content-studio-test-session-secret-000000000';
  process.env.CSRF_SECRET = 'content-studio-test-csrf-secret-000000000';
  process.env.SIGNED_URL_SECRET = 'content-studio-test-signed-url-secret-000000000';
  process.env.MFA_ENCRYPTION_KEY = '5'.repeat(64);
  process.env.ADMIN_BOOTSTRAP_EMAIL = 'admin@humanitybridge.org';
  process.env.ADMIN_BOOTSTRAP_PASSWORD = 'BridgeAdmin#2026';
  process.env.SEED_COORDINATOR_PASSWORD = 'Coordinator#2026';

  const [{ createApiApp }, { seedIfEmpty }, { closeDb }, database] = await Promise.all([
    import('../backend/src/app/app'),
    import('../backend/src/database/seeds/seed'),
    import('../backend/src/database/index'),
    import('../backend/src/database/index'),
  ]);
  let server: Server | undefined;
  try {
    await seedIfEmpty();
    const app = createApiApp();
    server = app.listen(0, '127.0.0.1');
    await new Promise<void>((resolve) => server?.once('listening', resolve));
    const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1`;
    const login = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: process.env.ADMIN_BOOTSTRAP_EMAIL, password: process.env.ADMIN_BOOTSTRAP_PASSWORD }),
    });
    assert.equal(login.status, 200);
    const jar = new CookieJar();
    jar.capture(login);
    const mutationHeaders = { Cookie: jar.header(), 'Content-Type': 'application/json', 'X-CSRF-Token': jar.csrf() };
    const unauthorisedCreate = await fetch(`${baseUrl}/admin/cms-content`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'GENERAL_POST', title: 'Unauthorised', body: { type: 'doc', content: [] } }),
    });
    assert.equal(unauthorisedCreate.status, 401);
    const coordinatorLogin = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'nyamal.gatluak@humanitybridge.org', password: process.env.SEED_COORDINATOR_PASSWORD }),
    });
    assert.equal(coordinatorLogin.status, 200);
    const coordinatorJar = new CookieJar();
    coordinatorJar.capture(coordinatorLogin);
    const coordinatorHeaders = { Cookie: coordinatorJar.header(), 'Content-Type': 'application/json', 'X-CSRF-Token': coordinatorJar.csrf() };
    const coordinatorSubmission = await fetch(`${baseUrl}/coordinator/cms-content`, {
      method: 'POST', headers: coordinatorHeaders,
      body: JSON.stringify({ type: 'COMMUNITY_UPDATE', title: 'Coordinator content reference', summary: '', body: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'A real coordinator submission.' }] }] } }),
    });
    assert.equal(coordinatorSubmission.status, 201);
    const coordinatorPayload = await coordinatorSubmission.json() as { data: { publicationReference: string | null } };
    assert.match(coordinatorPayload.data.publicationReference || '', /^HBS-\d{4}-\d{6}$/);
    const body = { type: 'GENERAL_POST', title: 'Test publishing workflow', summary: '', body: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Accurate text-only test content.' }] }] } };

    for (const type of ['GENERAL_POST', 'NEWS_ANNOUNCEMENT', 'SUCCESS_STORY', 'CAMPAIGN', 'COMMUNITY_UPDATE']) {
      const textOnlyResponse = await fetch(`${baseUrl}/admin/cms-content`, {
        method: 'POST',
        headers: mutationHeaders,
        body: JSON.stringify({
          type,
          title: `${type} text-only test`,
          summary: '',
          body: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Text-only publication.' }] }] },
        }),
      });
      assert.equal(textOnlyResponse.status, 201, `${type} should support text-only creation`);
      const textOnly = await textOnlyResponse.json() as { data: { publicationReference: string | null } };
      assert.match(textOnly.data.publicationReference || '', /^HBS-\d{4}-\d{6}$/);
    }

    const concurrentResponses = await Promise.all([1, 2].map((number) =>
      fetch(`${baseUrl}/admin/cms-content`, {
        method: 'POST',
        headers: mutationHeaders,
        body: JSON.stringify({
          type: 'GENERAL_POST',
          title: `Concurrent reference test ${number}`,
          summary: '',
          body: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: `Concurrent record ${number}.` }] }] },
        }),
      }),
    ));
    const concurrentPayloads = await Promise.all(concurrentResponses.map((response) =>
      response.json() as Promise<{ data: { publicationReference: string | null } }>,
    ));
    assert.equal(concurrentResponses.every((response) => response.status === 201), true);
    assert.notEqual(concurrentPayloads[0].data.publicationReference, concurrentPayloads[1].data.publicationReference);

    const newsCreate = await fetch(`${baseUrl}/admin/cms-content`, {
      method: 'POST',
      headers: mutationHeaders,
      body: JSON.stringify({
        type: 'NEWS_ANNOUNCEMENT',
        title: 'Public news route test',
        summary: 'A database-backed news record.',
        body: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Public news test content.' }] }] },
      }),
    });
    assert.equal(newsCreate.status, 201);
    const newsPayload = await newsCreate.json() as { data: { id: number; slug: string } };
    const bypassApproval = await fetch(`${baseUrl}/admin/cms-content/${newsPayload.data.id}/status`, {
      method: 'PATCH',
      headers: mutationHeaders,
      body: JSON.stringify({ status: 'PUBLISHED', notes: 'This must not bypass approval.' }),
    });
    assert.equal(bypassApproval.status, 409, 'Draft content must not be published before editorial approval.');
    const privateBeforeApproval = await fetch(`${baseUrl}/cms-content/NEWS_ANNOUNCEMENT/${newsPayload.data.slug}`);
    assert.equal(privateBeforeApproval.status, 404, 'Draft content must remain unavailable on public routes.');
    for (const [status, notes] of [['PENDING_REVIEW', ''], ['APPROVED', 'News editorial review approved.'], ['PUBLISHED', 'News approved for public release.']] as const) {
      const transitionResponse = await fetch(`${baseUrl}/admin/cms-content/${newsPayload.data.id}/status`, {
        method: 'PATCH', headers: mutationHeaders, body: JSON.stringify({ status, notes }),
      });
      assert.equal(transitionResponse.status, 200);
    }
    const publicNews = await fetch(`${baseUrl}/cms-content/NEWS_ANNOUNCEMENT`);
    assert.equal(publicNews.status, 200);
    const publicNewsPayload = await publicNews.json() as { data: Array<{ id: number }> };
    assert.ok(publicNewsPayload.data.some((record) => record.id === newsPayload.data.id));

    const createdResponse = await fetch(`${baseUrl}/admin/cms-content`, { method: 'POST', headers: mutationHeaders, body: JSON.stringify(body) });
    assert.equal(createdResponse.status, 201);
    const created = await createdResponse.json() as { data: { id: number; status: string; slug: string; publicationReference: string | null } };
    assert.equal(created.data.status, 'DRAFT');
    assert.match(created.data.publicationReference || '', /^HBS-\d{4}-\d{6}$/);

    const listResponse = await fetch(`${baseUrl}/admin/cms-content?q=publishing&page=1`, { headers: { Cookie: jar.header() } });
    assert.equal(listResponse.status, 200);
    const listed = await listResponse.json() as { data: { items: Array<{ id: number; wasEdited: boolean }>; total: number } };
    assert.equal(listed.data.total, 1);
    assert.equal(listed.data.items[0].id, created.data.id);

    const updateResponse = await fetch(`${baseUrl}/admin/cms-content/${created.data.id}`, { method: 'PUT', headers: mutationHeaders, body: JSON.stringify({ ...body, title: 'Test publishing workflow edited' }) });
    assert.equal(updateResponse.status, 200);
    const detailResponse = await fetch(`${baseUrl}/admin/cms-content/${created.data.id}`, { headers: { Cookie: jar.header() } });
    assert.equal(detailResponse.status, 200);
    const detailPayload = await detailResponse.json() as { data: { publicationReference: string | null; title: string } };
    assert.equal(detailPayload.data.publicationReference, created.data.publicationReference);
    assert.equal(detailPayload.data.title, 'Test publishing workflow edited');
    const editedListResponse = await fetch(`${baseUrl}/admin/cms-content?types=GENERAL_POST,COMMUNITY_UPDATE&q=publishing`, { headers: { Cookie: jar.header() } });
    assert.equal(editedListResponse.status, 200);
    const editedList = await editedListResponse.json() as {
      data: { items: Array<{ id: number; wasEdited: boolean; lastEditorName: string | null; lastEditedAt: string | null }> };
    };
    const editedRecord = editedList.data.items.find((item) => item.id === created.data.id);
    assert.ok(editedRecord?.wasEdited);
    assert.ok(editedRecord.lastEditedAt);

    const wrongTypeResponse = await fetch(`${baseUrl}/admin/cms-content?type=COMMUNITY_UPDATE&q=publishing`, { headers: { Cookie: jar.header() } });
    const wrongType = await wrongTypeResponse.json() as { data: { items: Array<{ id: number }> } };
    assert.equal(wrongTypeResponse.status, 200);
    assert.equal(wrongType.data.items.some((item) => item.id === created.data.id), false);
    const invalidTypesResponse = await fetch(`${baseUrl}/admin/cms-content?types=ANNOUNCEMENT,INVALID`, { headers: { Cookie: jar.header() } });
    assert.equal(invalidTypesResponse.status, 400);

    const transition = async (status: string, notes = '') => fetch(`${baseUrl}/admin/cms-content/${created.data.id}/status`, {
      method: 'PATCH',
      headers: mutationHeaders,
      body: JSON.stringify({ status, notes }),
    });
    assert.equal((await transition('PENDING_REVIEW')).status, 200);
    assert.equal((await transition('DRAFT')).status, 200, 'An editor must be able to return submitted content to draft for changes.');
    assert.equal((await transition('PENDING_REVIEW')).status, 200);
    assert.equal((await transition('APPROVED', 'Editorial review approved.')).status, 200);
    assert.equal((await transition('PUBLISHED', 'Approved for public release.')).status, 200);

    const publicResponse = await fetch(`${baseUrl}/cms-content/GENERAL_POST`);
    assert.equal(publicResponse.status, 200);
    const publicContent = await publicResponse.json() as { data: Array<{ id: number; title: string }> };
    assert.ok(publicContent.data.some((item) => item.id === created.data.id));

    const unpublish = await transition('APPROVED', 'Unpublishing for review.');
    assert.equal(unpublish.status, 200);
    const privateResponse = await fetch(`${baseUrl}/cms-content/GENERAL_POST/${created.data.slug}`);
    assert.equal(privateResponse.status, 404, 'Unpublished content must disappear from public detail routes.');
    assert.equal((await transition('PUBLISHED', 'Republishing after hiding.')).status, 200);
    const restoredPublicResponse = await fetch(`${baseUrl}/cms-content/GENERAL_POST/${created.data.slug}`);
    assert.equal(restoredPublicResponse.status, 200, 'Approved hidden content can be shown publicly again.');

    assert.equal((await transition('ARCHIVED', 'Archive after unpublishing.')).status, 200);
    assert.equal((await transition('DRAFT')).status, 200);

    const duplicate = await fetch(`${baseUrl}/admin/cms-content/${created.data.id}/duplicate`, { method: 'POST', headers: mutationHeaders });
    assert.equal(duplicate.status, 201);
    const copied = await duplicate.json() as { data: { id: number; status: string } };
    assert.equal(copied.data.status, 'DRAFT');
    assert.notEqual(copied.data.id, created.data.id);
    const deleteCopy = await fetch(`${baseUrl}/admin/cms-content/${copied.data.id}`, { method: 'DELETE', headers: mutationHeaders });
    assert.equal(deleteCopy.status, 200);

    const history = await fetch(`${baseUrl}/admin/cms-content/${created.data.id}/history`, { headers: { Cookie: jar.header() } });
    assert.equal(history.status, 200);
    const historyPayload = await history.json() as { data: Array<{ action: string; details: Record<string, unknown> }> };
    assert.ok(historyPayload.data.some((entry) => entry.action === 'CMS_CONTENT_CREATED'));
    assert.ok(historyPayload.data.some((entry) => entry.action === 'CMS_CONTENT_PUBLISHED'));
    const savedVersion = historyPayload.data.find((entry) => entry.action.startsWith('CMS_CONTENT_VERSION_'));
    assert.ok(savedVersion, 'Editing content must preserve its prior version.');
    assert.equal((savedVersion.details.snapshot as { title: string }).title, 'Test publishing workflow');

    const audit = await database.db.select({ action: database.schema.auditLogs.action }).from(database.schema.auditLogs)
      .where(eq(database.schema.auditLogs.resourceId, String(created.data.id)));
    assert.ok(audit.some((row) => row.action === 'CMS_CONTENT_CREATED'));
    assert.ok(audit.some((row) => row.action === 'CMS_CONTENT_PUBLISHED'));
  } finally {
    if (server) await new Promise<void>((resolve, reject) => server!.close((error) => error ? reject(error) : resolve()));
    await closeDb();
    await fs.rm(directory, { recursive: true, force: true });
  }
}

import { eq } from 'drizzle-orm';
test('content studio persists drafts, reviews and publishes only approved CMS entries', { timeout: 180_000 }, runContentLifecycle);
