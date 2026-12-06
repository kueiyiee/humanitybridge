import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

class CookieJar {
  private cookies = new Map<string, string>();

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

function totp(secret: string): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = '';
  for (const character of secret) bits += alphabet.indexOf(character).toString(2).padStart(5, '0');
  const key = Buffer.from(bits.match(/.{8}/g)!.map((byte) => Number.parseInt(byte, 2)));
  const counter = Math.floor(Date.now() / 30_000);
  const message = Buffer.alloc(8);
  message.writeBigUInt64BE(BigInt(counter));
  const digest = createHmac('sha1', key).update(message).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const binary = digest.readUInt32BE(offset) & 0x7fffffff;
  return String(binary % 1_000_000).padStart(6, '0');
}

test('MFA status and setup are available to the signed-in account without exposing stored secrets', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'humanitybridge-mfa-'));
  process.env.NODE_ENV = 'test';
  process.env.DATABASE_URL = '';
  process.env.USE_MYSQL = 'false';
  process.env.APP_URL = 'http://localhost:3001';
  process.env.SQLITE_DB_PATH = path.join(directory, 'mfa.db');
  process.env.PUBLIC_MEDIA_DIR = path.join(directory, 'public');
  process.env.PRIVATE_STORAGE_DIR = path.join(directory, 'private');
  process.env.SESSION_SECRET = 'mfa-test-session-secret-000000000000';
  process.env.CSRF_SECRET = 'mfa-test-csrf-secret-000000000000';
  process.env.SIGNED_URL_SECRET = 'mfa-test-signed-url-secret-000000000000';
  process.env.MFA_ENCRYPTION_KEY = '1'.repeat(64);
  process.env.ADMIN_BOOTSTRAP_EMAIL = 'mfa-admin@humanitybridge.org';
  process.env.ADMIN_BOOTSTRAP_PASSWORD = 'BridgeAdmin#2026';
  process.env.SEED_COORDINATOR_PASSWORD = 'Coordinator#2026';

  const [{ createApiApp }, { seedIfEmpty }, { closeDb }] = await Promise.all([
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
    const unauthenticated = await fetch(`${baseUrl}/auth/mfa/status`);
    assert.equal(unauthenticated.status, 401);

    const login = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: process.env.ADMIN_BOOTSTRAP_EMAIL, password: process.env.ADMIN_BOOTSTRAP_PASSWORD }),
    });
    assert.equal(login.status, 200);
    const cookies = new CookieJar();
    cookies.capture(login);
    const headers = {
      Cookie: cookies.header(),
      'X-CSRF-Token': cookies.csrf(),
      Origin: new URL(baseUrl).origin,
    };

    const status = await fetch(`${baseUrl}/auth/mfa/status`, { headers });
    assert.equal(status.status, 200);
    const statusBody = await status.json() as { data: Record<string, unknown> };
    assert.deepEqual(statusBody.data, { enabled: false });

    const setup = await fetch(`${baseUrl}/auth/mfa/setup`, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: process.env.ADMIN_BOOTSTRAP_PASSWORD }),
    });
    assert.equal(setup.status, 200);
    const setupBody = await setup.json() as { data: { secret: string; otpauthUri: string } };
    assert.match(setupBody.data.secret, /^[A-Z2-7]{32}$/);
    const uri = new URL(setupBody.data.otpauthUri);
    assert.equal(uri.protocol, 'otpauth:');
    assert.equal(uri.searchParams.get('issuer'), 'HumanityBridge SS');
    assert.equal(uri.searchParams.get('secret'), setupBody.data.secret);

    const enable = await fetch(`${baseUrl}/auth/mfa/enable`, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: totp(setupBody.data.secret) }),
    });
    assert.equal(enable.status, 200);

    const enabledStatus = await fetch(`${baseUrl}/auth/mfa/status`, { headers });
    assert.equal(enabledStatus.status, 200);
    const enabledBody = await enabledStatus.json() as { data: Record<string, unknown> };
    assert.deepEqual(enabledBody.data, { enabled: true });
    assert.equal(JSON.stringify(enabledBody).includes(setupBody.data.secret), false);

    const disable = await fetch(`${baseUrl}/auth/mfa/disable`, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: process.env.ADMIN_BOOTSTRAP_PASSWORD, code: totp(setupBody.data.secret) }),
    });
    assert.equal(disable.status, 200);
    const revokedStatus = await fetch(`${baseUrl}/auth/mfa/status`, { headers });
    assert.equal(revokedStatus.status, 401, 'Disabling MFA revokes the active session');
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    await closeDb();
    await fs.rm(directory, { recursive: true, force: true });
  }
});
