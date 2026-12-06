import test from 'node:test';
import { hasValidMagicSignature } from '../backend/src/utils/fileValidation';
import { matchesConfiguredOrigin } from '../backend/src/utils/requestOrigin';
import assert from 'node:assert/strict';
import {
  decryptMfaSecret,
  encryptMfaSecret,
  MfaSecretAuthenticationError,
  signHmac,
  verifyHmac,
} from '../backend/src/utils/crypto';
import { env, validateEnvironment } from '../backend/src/config/env';
import { apiRequest } from '../frontend/src/services/api';

process.env.MFA_ENCRYPTION_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

test('development startup requires a stable CSRF secret', () => {
  if (env.isProduction) return;

  const originalSecret = process.env.CSRF_SECRET;
  try {
    delete process.env.CSRF_SECRET;
    assert.throws(validateEnvironment, /stable CSRF_SECRET of at least 32 characters/);

    process.env.CSRF_SECRET = 'x'.repeat(32);
    assert.doesNotThrow(validateEnvironment);
  } finally {
    if (originalSecret === undefined) delete process.env.CSRF_SECRET;
    else process.env.CSRF_SECRET = originalSecret;
  }
});

test('API client retries once with the refreshed CSRF cookie after a stale signature', async () => {
  const originalDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const originalFetch = globalThis.fetch;
  let cookie = 'hb_csrf=stale-token';
  let requestCount = 0;

  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: { get cookie() { return cookie; } },
  });
  globalThis.fetch = async (_input, init) => {
    requestCount += 1;
    if (requestCount === 1) {
      cookie = 'hb_csrf=fresh-token';
      return new Response(JSON.stringify({ success: false, message: 'Invalid CSRF signature' }), {
        status: 403,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    assert.equal(new Headers(init?.headers).get('X-CSRF-Token'), 'fresh-token');
    return new Response(JSON.stringify({ success: true, data: { id: 1 } }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  try {
    const response = await apiRequest<{ id: number }>('/admin/campaigns', {
      method: 'POST',
      body: JSON.stringify({ title: 'Recovery check' }),
    });
    assert.equal(requestCount, 2);
    assert.deepEqual(response.data, { id: 1 });
  } finally {
    globalThis.fetch = originalFetch;
    if (originalDocument) Object.defineProperty(globalThis, 'document', originalDocument);
    else Reflect.deleteProperty(globalThis, 'document');
  }
});

test('MFA secret encryption round-trips and uses a versioned envelope', () => {
  const secret = 'JBSWY3DPEHPK3PXP';
  const encrypted = encryptMfaSecret(secret);

  assert.match(encrypted, /^v1:/);
  assert.notEqual(encrypted, secret);
  assert.equal(decryptMfaSecret(encrypted), secret);
});

test('MFA secret encryption uses a fresh nonce', () => {
  const secret = 'JBSWY3DPEHPK3PXP';
  assert.notEqual(encryptMfaSecret(secret), encryptMfaSecret(secret));
});

test('tampered MFA ciphertext is rejected', () => {
  const encrypted = encryptMfaSecret('JBSWY3DPEHPK3PXP');
  const parts = encrypted.split(':');
  parts[3] = `${parts[3].slice(0, -2)}00`;
  assert.throws(() => decryptMfaSecret(parts.join(':')), MfaSecretAuthenticationError);
});

test('MFA secrets encrypted with a different key fail with an actionable error', () => {
  const encrypted = encryptMfaSecret('JBSWY3DPEHPK3PXP');
  const originalKey = process.env.MFA_ENCRYPTION_KEY;
  process.env.MFA_ENCRYPTION_KEY = 'abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789';

  try {
    assert.throws(() => decryptMfaSecret(encrypted), MfaSecretAuthenticationError);
  } finally {
    process.env.MFA_ENCRYPTION_KEY = originalKey;
  }
});

test('HMAC verification rejects modified payloads', () => {
  const secret = 'test-webhook-secret';
  const signature = signHmac('original-payload', secret);
  assert.equal(verifyHmac('original-payload', signature, secret), true);
  assert.equal(verifyHmac('modified-payload', signature, secret), false);
});

test('file signatures validate the complete WebP container marker', () => {
  const webp = Buffer.from('524946462400000057454250', 'hex');
  const wav = Buffer.from('524946462400000057415645', 'hex');
  assert.equal(hasValidMagicSignature(webp, 'image/webp'), true);
  assert.equal(hasValidMagicSignature(wav, 'image/webp'), false);
});

test('file signature validation rejects short and mismatched content', () => {
  assert.equal(hasValidMagicSignature(Buffer.from([0xff, 0xd8]), 'image/jpeg'), false);
  assert.equal(hasValidMagicSignature(Buffer.from('%PDF-1.7'), 'image/jpeg'), false);
  assert.equal(hasValidMagicSignature(Buffer.from('%PDF-1.7'), 'application/pdf'), true);
});

test('JPEG and PNG signatures require their complete file markers', () => {
  const jpeg = Buffer.from('ffd8ffe000', 'hex');
  const png = Buffer.from('89504e470d0a1a0a', 'hex');
  const truncatedPng = Buffer.from('89504e47', 'hex');
  assert.equal(hasValidMagicSignature(jpeg, 'image/jpeg'), true);
  assert.equal(hasValidMagicSignature(png, 'image/png'), true);
  assert.equal(hasValidMagicSignature(truncatedPng, 'image/png'), false);
});

test('AVIF uploads require the ISO base media file type marker', () => {
  const avif = Buffer.from('000000186674797061766966', 'hex');
  const nonAvif = Buffer.from('00000018667479706d69736f', 'hex');
  assert.equal(hasValidMagicSignature(avif, 'image/avif'), true);
  assert.equal(hasValidMagicSignature(nonAvif, 'image/avif'), false);
});

test('request origin validation accepts the configured application origin', () => {
  assert.equal(
    matchesConfiguredOrigin('https://humanitybridge.example', undefined, 'https://humanitybridge.example'),
    true,
  );
});

test('request origin validation accepts the actual request origin when APP_URL differs', () => {
  assert.equal(
    matchesConfiguredOrigin(
      'http://localhost',
      undefined,
      'http://localhost:3001',
      'http://localhost',
    ),
    true,
  );
});

test('request origin validation rejects cross-origin browser mutations', () => {
  assert.equal(
    matchesConfiguredOrigin(
      'https://attacker.example',
      undefined,
      'https://humanitybridge.example',
      'https://humanitybridge.example',
    ),
    false,
  );
});

test('request origin validation uses Referer when Origin is unavailable', () => {
  assert.equal(
    matchesConfiguredOrigin(undefined, 'https://attacker.example/path', 'https://humanitybridge.example'),
    false,
  );
});

test('request origin validation rejects malformed browser origin values', () => {
  assert.equal(matchesConfiguredOrigin('null', undefined, 'https://humanitybridge.example'), false);
});
