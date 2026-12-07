import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { eq } from 'drizzle-orm';
import { DEFAULT_PUBLIC_SITE_CONTENT, publicSiteContentSchema, type PublicSiteContent } from '../packages/shared/contracts/siteContent';

class CookieJar {
  private readonly cookies = new Map<string, string>();

  capture(response: Response) {
    for (const raw of response.headers.getSetCookie()) {
      const [pair] = raw.split(';');
      const separator = pair.indexOf('=');
      if (separator > 0) this.cookies.set(pair.slice(0, separator), pair.slice(separator + 1));
    }
  }

  header() {
    return [...this.cookies.entries()].map(([key, value]) => `${key}=${value}`).join('; ');
  }

  csrf() {
    return decodeURIComponent(this.cookies.get('hb_csrf') || '');
  }
}

async function runSiteContentIntegration() {
  const legacyFooter = { ...DEFAULT_PUBLIC_SITE_CONTENT.footer } as Record<string, unknown>;
  delete legacyFooter.telephone;
  delete legacyFooter.website;
  const parsedLegacyContent = publicSiteContentSchema.parse({
    ...DEFAULT_PUBLIC_SITE_CONTENT,
    footer: legacyFooter,
  });
  assert.equal(parsedLegacyContent.footer.telephone, '', 'Existing saved content defaults the newly added telephone field');
  assert.equal(parsedLegacyContent.footer.website, '', 'Existing saved content defaults the newly added website field');

  const twentyBackgroundImages = publicSiteContentSchema.safeParse({
    ...DEFAULT_PUBLIC_SITE_CONTENT,
    hero: {
      ...DEFAULT_PUBLIC_SITE_CONTENT.hero,
      backgroundMediaIds: Array.from({ length: 20 }, (_, index) => index + 1),
    },
  });
  assert.equal(twentyBackgroundImages.success, true, 'The homepage supports a collection of up to twenty background images');
  const twentyOneBackgroundImages = publicSiteContentSchema.safeParse({
    ...DEFAULT_PUBLIC_SITE_CONTENT,
    hero: {
      ...DEFAULT_PUBLIC_SITE_CONTENT.hero,
      backgroundMediaIds: Array.from({ length: 21 }, (_, index) => index + 1),
    },
  });
  assert.equal(twentyOneBackgroundImages.success, false, 'The homepage rejects collections larger than twenty images');

  const testDirectory = await fs.mkdtemp(path.join(os.tmpdir(), 'humanitybridge-site-content-'));
  process.env.NODE_ENV = 'test';
  process.env.DATABASE_URL = '';
  process.env.USE_MYSQL = 'false';
  process.env.SQLITE_DB_PATH = path.join(testDirectory, 'integration.db');
  process.env.PUBLIC_MEDIA_DIR = path.join(testDirectory, 'public');
  process.env.PRIVATE_STORAGE_DIR = path.join(testDirectory, 'private');
  process.env.SESSION_SECRET = 'site-content-test-session-secret-000000000000';
  process.env.CSRF_SECRET = 'site-content-test-csrf-secret-000000000000';
  process.env.SIGNED_URL_SECRET = 'site-content-test-signed-url-secret-000000000000';
  process.env.MFA_ENCRYPTION_KEY = '1'.repeat(64);
  process.env.ADMIN_BOOTSTRAP_EMAIL = 'site-content-admin@humanitybridge.test';
  process.env.ADMIN_BOOTSTRAP_PASSWORD = `SiteContent#${randomBytes(32).toString('hex')}`;
  process.env.SEED_COORDINATOR_PASSWORD = `SiteCoordinator#${randomBytes(32).toString('hex')}`;

  const [{ createApiApp }, { seedIfEmpty }, { closeDb, db, schema }] = await Promise.all([
    import('../backend/src/app/app'),
    import('../backend/src/database/seeds/seed'),
    import('../backend/src/database/index'),
  ]);
  const server = createApiApp().listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    await seedIfEmpty();

    const login = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: process.env.ADMIN_BOOTSTRAP_EMAIL,
        password: process.env.ADMIN_BOOTSTRAP_PASSWORD,
      }),
    });
    assert.equal(login.status, 200);
    const adminCookies = new CookieJar();
    adminCookies.capture(login);
    const adminHeaders = {
      Cookie: adminCookies.header(),
      'X-CSRF-Token': adminCookies.csrf(),
    };

    const unauthorisedSave = await fetch(`${baseUrl}/api/v1/admin/site-content`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(unauthorisedSave.status, 401);

    const coordinatorLogin = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'nyamal.gatluak@humanitybridge.org',
        password: process.env.SEED_COORDINATOR_PASSWORD,
      }),
    });
    assert.equal(coordinatorLogin.status, 200);
    const coordinatorCookies = new CookieJar();
    coordinatorCookies.capture(coordinatorLogin);
    const coordinatorSave = await fetch(`${baseUrl}/api/v1/admin/site-content`, {
      method: 'PUT',
      headers: {
        Cookie: coordinatorCookies.header(),
        'X-CSRF-Token': coordinatorCookies.csrf(),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({}),
    });
    assert.equal(coordinatorSave.status, 403, 'Only authorised administrators can change homepage hero media.');

    const initialResponse = await fetch(`${baseUrl}/api/v1/public/overview`);
    assert.equal(initialResponse.status, 200);
    const initial = await initialResponse.json() as {
      data: { siteContent: { hero: { headline: string; imageUrl: string | null } } | null };
    };
    assert.equal(initial.data.siteContent?.hero.headline, 'Every Story Matters. Every Life Deserves Dignity.');
    assert.equal(initial.data.siteContent?.hero.imageUrl, null);

    const contentResponse = await fetch(`${baseUrl}/api/v1/admin/site-content`, {
      headers: { Cookie: adminCookies.header() },
    });
    assert.equal(contentResponse.status, 200);
    const contentResult = await contentResponse.json() as {
      data: { content: PublicSiteContent };
    };

    const auditResponse = await fetch(`${baseUrl}/api/v1/admin/audit-logs`, {
      headers: { Cookie: adminCookies.header() },
    });
    assert.equal(auditResponse.status, 200, 'Platform Administrators can read the audit trail');

    const uploadImage = async (name: string) => {
      const form = new FormData();
      form.append('file', new Blob([
        Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x04]),
      ], { type: 'image/png' }), name);
      form.append('scope', 'PUBLIC_SITE');
      form.append('altText', 'Community members planning a local response together');
      const response = await fetch(`${baseUrl}/api/v1/media/upload`, {
        method: 'POST',
        headers: adminHeaders,
        body: form,
      });
      assert.equal(response.status, 201);
      return await response.json() as { data: { id: number; publicUrl: string } };
    };

    const firstImage = await uploadImage('homepage-first.png');
    const [persistedFirstImage] = await db.select({
      storageScope: schema.mediaFiles.storageScope,
      mimeType: schema.mediaFiles.mimeType,
      altText: schema.mediaFiles.altText,
    }).from(schema.mediaFiles).where(eq(schema.mediaFiles.id, firstImage.data.id)).limit(1);
    assert.deepEqual(persistedFirstImage, {
      storageScope: 'PUBLIC_SITE',
      mimeType: 'image/png',
      altText: 'Community members planning a local response together',
    });
    const firstContent = {
      ...contentResult.data.content,
      hero: {
        ...contentResult.data.content.hero,
        headline: 'A database-managed homepage headline',
        imageMediaId: firstImage.data.id,
        imageAltText: 'Community members planning a local response together',
      },
      footer: {
        ...contentResult.data.content.footer,
        officeRegion: 'Juba, South Sudan',
        telephone: '+211 900 000 000',
        website: 'https://example.org',
        contactEmail: 'contact@example.org',
      },
    };
    const saveFirst = await fetch(`${baseUrl}/api/v1/admin/site-content`, {
      method: 'PUT',
      headers: { ...adminHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify(firstContent),
    });
    assert.equal(saveFirst.status, 200);

    const publicAfterSave = await fetch(`${baseUrl}/api/v1/public/overview`);
    const updated = await publicAfterSave.json() as {
      data: { siteContent: { hero: { headline: string; imageUrl: string | null }; footer: { officeRegion: string; telephone: string; website: string; contactEmail: string } } };
    };
    assert.equal(updated.data.siteContent.hero.headline, 'A database-managed homepage headline');
    assert.equal(updated.data.siteContent.footer.officeRegion, 'Juba, South Sudan');
    assert.equal(updated.data.siteContent.footer.telephone, '+211 900 000 000');
    assert.equal(updated.data.siteContent.footer.website, 'https://example.org');
    assert.equal(updated.data.siteContent.footer.contactEmail, 'contact@example.org');
    assert.equal(updated.data.siteContent.hero.imageUrl, firstImage.data.publicUrl);
    assert.equal((await fetch(new URL(firstImage.data.publicUrl, baseUrl))).status, 200);

    const [adminUser] = await db.select({ id: schema.users.id })
      .from(schema.users)
      .where(eq(schema.users.email, process.env.ADMIN_BOOTSTRAP_EMAIL!.toLowerCase()))
      .limit(1);
    assert.ok(adminUser);
    await db.insert(schema.cmsContent).values({
      type: 'ANNOUNCEMENT',
      slug: 'site-content-media-reference-test',
      title: 'Media reference integration test',
      summary: 'Checks the managed-media reference guard.',
      bodyJson: JSON.stringify({ image: firstImage.data.publicUrl }),
      authorId: adminUser.id,
      status: 'DRAFT',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    const mediaLibraryResponse = await fetch(`${baseUrl}/api/v1/media/library`, {
      headers: { Cookie: adminCookies.header() },
    });
    const mediaLibrary = await mediaLibraryResponse.json() as {
      data: Array<{ id: number; usageCount: number; content: Array<{ title: string }> }>;
    };
    const firstImageEntry = mediaLibrary.data.find((image) => image.id === firstImage.data.id);
    assert.equal(firstImageEntry?.usageCount, 2, 'CMS and homepage references are both reported');
    assert.equal(firstImageEntry?.content[0]?.title, 'Media reference integration test');

    const protectedDelete = await fetch(`${baseUrl}/api/v1/media/library/${firstImage.data.id}`, {
      method: 'DELETE',
      headers: adminHeaders,
    });
    assert.equal(protectedDelete.status, 409, 'Referenced homepage media must not be deleted');

    const secondImage = await uploadImage('homepage-second.png');
    const [persistedSecondImage] = await db.select({
      storageScope: schema.mediaFiles.storageScope,
      mimeType: schema.mediaFiles.mimeType,
      altText: schema.mediaFiles.altText,
    }).from(schema.mediaFiles).where(eq(schema.mediaFiles.id, secondImage.data.id)).limit(1);
    assert.deepEqual(persistedSecondImage, {
      storageScope: 'PUBLIC_SITE',
      mimeType: 'image/png',
      altText: 'Community members planning a local response together',
    });
    const secondContent = {
      ...firstContent,
      hero: { ...firstContent.hero, imageMediaId: secondImage.data.id },
    };
    const saveReplacement = await fetch(`${baseUrl}/api/v1/admin/site-content`, {
      method: 'PUT',
      headers: { ...adminHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify(secondContent),
    });
    assert.equal(saveReplacement.status, 200);
    assert.equal((await fetch(new URL(firstImage.data.publicUrl, baseUrl))).status, 404,
      'Replaced media must stop being publicly served immediately');

    await db.update(schema.cmsContent)
      .set({ bodyJson: '{}' })
      .where(eq(schema.cmsContent.slug, 'site-content-media-reference-test'));

    const refreshedLibraryResponse = await fetch(`${baseUrl}/api/v1/media/library`, {
      headers: { Cookie: adminCookies.header() },
    });
    const refreshedLibrary = await refreshedLibraryResponse.json() as {
      data: Array<{ id: number; usageCount: number; usedInSite: boolean }>;
    };
    assert.equal(refreshedLibrary.data.find((image) => image.id === firstImage.data.id)?.usageCount, 0);
    assert.equal(refreshedLibrary.data.find((image) => image.id === firstImage.data.id)?.usedInSite, false);
    assert.equal(refreshedLibrary.data.find((image) => image.id === secondImage.data.id)?.usedInSite, true,
      'The currently selected image is the active homepage hero image.');

    const removeOldImage = await fetch(`${baseUrl}/api/v1/media/library/${firstImage.data.id}`, {
      method: 'DELETE',
      headers: adminHeaders,
    });
    assert.equal(removeOldImage.status, 200, 'Unreferenced homepage media may be deleted safely');
    assert.equal((await fetch(new URL(secondImage.data.publicUrl, baseUrl))).status, 200);

    await new Promise<void>((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
    await closeDb();
    const restartCheck = spawnSync(
      process.execPath,
      ['--import', 'tsx', 'tests/fixtures/site-content-restart-check.ts'],
      {
        cwd: process.cwd(),
        env: { ...process.env, EXPECTED_HERO_IMAGE_ID: String(secondImage.data.id) },
        encoding: 'utf8',
      },
    );
    assert.equal(restartCheck.status, 0, `Homepage media did not survive process restart:\n${restartCheck.stderr}`);
    assert.match(restartCheck.stdout, /SITE_CONTENT_PROCESS_RESTART_CHECK_PASSED/);
  } finally {
    if (server.listening) {
      await new Promise<void>((resolve, reject) => {
        server.close((error) => error ? reject(error) : resolve());
      });
    }
    await closeDb().catch(() => undefined);
    await fs.rm(testDirectory, { recursive: true, force: true });
  }
}

test('administrator edits public homepage content and manages referenced media', runSiteContentIntegration);
