import assert from 'node:assert/strict';
import test from 'node:test';
import { getImageDimensions, validateHeroImageDimensions } from '../backend/src/utils/fileValidation';

function pngHeader(width: number, height: number): Buffer {
  const buffer = Buffer.alloc(24);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(buffer);
  Buffer.from([0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52]).copy(buffer, 8);
  buffer.writeUInt32BE(width, 16);
  buffer.writeUInt32BE(height, 20);
  return buffer;
}

test('hero image dimensions are parsed and bounded before upload or publication', () => {
  const supported = getImageDimensions(pngHeader(1600, 900), 'image/png');
  assert.deepEqual(supported, { width: 1600, height: 900 });
  assert.equal(validateHeroImageDimensions(supported), true);
  assert.equal(validateHeroImageDimensions(getImageDimensions(pngHeader(320, 180), 'image/png')), false);
  assert.equal(validateHeroImageDimensions(getImageDimensions(pngHeader(13_000, 900), 'image/png')), false);
  assert.equal(validateHeroImageDimensions(getImageDimensions(Buffer.from('not an image'), 'image/png')), false);
});

test('JPEG, WebP and AVIF headers expose the configured image bounds', () => {
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x07, 0x08, 0x03, 0x84, 0x06, 0x40]);
  assert.deepEqual(getImageDimensions(jpeg, 'image/jpeg'), { width: 1600, height: 900 });

  const webp = Buffer.alloc(30);
  webp.write('RIFF', 0, 'ascii');
  webp.write('WEBP', 8, 'ascii');
  webp.write('VP8X', 12, 'ascii');
  webp.writeUIntLE(1599, 24, 3);
  webp.writeUIntLE(899, 27, 3);
  assert.deepEqual(getImageDimensions(webp, 'image/webp'), { width: 1600, height: 900 });

  const avif = Buffer.alloc(32);
  avif.writeUInt32BE(20, 12);
  avif.write('ispe', 16, 'ascii');
  avif.writeUInt32BE(1600, 24);
  avif.writeUInt32BE(900, 28);
  assert.deepEqual(getImageDimensions(avif, 'image/avif'), { width: 1600, height: 900 });
});
