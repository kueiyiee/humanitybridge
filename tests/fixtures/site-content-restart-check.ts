import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createApiApp } from '../../backend/src/app/app';
import { env } from '../../backend/src/config/env';
import { closeDb, db, schema } from '../../backend/src/database/index';
import { eq } from 'drizzle-orm';

const imageId = Number(process.env.EXPECTED_HERO_IMAGE_ID);
assert.ok(Number.isSafeInteger(imageId) && imageId > 0, 'Expected a test hero media ID.');

const server = createApiApp().listen(0, '127.0.0.1');
await new Promise<void>((resolve, reject) => {
  server.once('error', reject);
  server.once('listening', resolve);
});

try {
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const baseUrl = `http://127.0.0.1:${address.port}`;
  const overviewResponse = await fetch(`${baseUrl}/api/v1/public/overview`);
  assert.equal(overviewResponse.status, 200);
  const overview = await overviewResponse.json() as {
    data: {
      siteContent: { hero: { imageMediaId: number; imageUrl: string | null } } | null;
      heroBackgrounds: {
        images: Array<{ mediaId: number; url: string }>;
        fallbackImages: Array<{ mediaId: number }>;
      };
    };
  };
  const hero = overview.data.siteContent?.hero;
  assert.equal(hero?.imageMediaId, imageId);
  assert.ok(hero?.imageUrl);
  const expectedBackgroundImageId = Number(process.env.EXPECTED_HERO_BACKGROUND_IMAGE_ID);
  assert.ok(Number.isSafeInteger(expectedBackgroundImageId) && expectedBackgroundImageId > 0);
  const publishedBackground = overview.data.heroBackgrounds.images.find((image) =>
    image.mediaId === expectedBackgroundImageId,
  );
  assert.ok(publishedBackground, 'The published hero background collection survives a fresh application process.');

  const [media] = await db.select({
    safeFilename: schema.mediaFiles.safeFilename,
    storageScope: schema.mediaFiles.storageScope,
    mimeType: schema.mediaFiles.mimeType,
    altText: schema.mediaFiles.altText,
  }).from(schema.mediaFiles).where(eq(schema.mediaFiles.id, imageId)).limit(1);
  assert.ok(media);
  assert.equal(media.storageScope, 'PUBLIC_SITE');
  assert.equal(media.mimeType, 'image/png');
  assert.equal(media.altText, 'Community members planning a local response together');
  await fs.access(path.join(env.publicMediaDir, media.safeFilename));

  const imageResponse = await fetch(new URL(hero!.imageUrl!, baseUrl));
  assert.equal(imageResponse.status, 200);
  const backgroundResponse = await fetch(new URL(publishedBackground.url, baseUrl));
  assert.equal(backgroundResponse.status, 200);
  console.log('SITE_CONTENT_PROCESS_RESTART_CHECK_PASSED');
} finally {
  await new Promise<void>((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  });
  await closeDb();
}
