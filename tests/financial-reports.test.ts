import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import test from 'node:test';

class CookieJar {
  private cookies = new Map<string, string>();

  capture(response: Response) {
    for (const raw of response.headers.getSetCookie()) {
      const [pair] = raw.split(';');
      const separator = pair.indexOf('=');
      if (separator > 0) this.cookies.set(pair.slice(0, separator).trim(), pair.slice(separator + 1).trim());
    }
  }

  header() {
    return [...this.cookies.entries()].map(([key, value]) => `${key}=${value}`).join('; ');
  }
}

async function runFinancialReportsIntegration() {
  const testDirectory = await fs.mkdtemp(path.join(os.tmpdir(), 'humanitybridge-financial-reports-'));
  process.env.NODE_ENV = 'test';
  process.env.DATABASE_URL = '';
  process.env.USE_MYSQL = 'false';
  process.env.SQLITE_DB_PATH = path.join(testDirectory, 'integration.db');
  process.env.PUBLIC_MEDIA_DIR = path.join(testDirectory, 'public');
  process.env.PRIVATE_STORAGE_DIR = path.join(testDirectory, 'private');
  process.env.SESSION_SECRET = 'financial-report-test-session-secret-000000000000';
  process.env.CSRF_SECRET = 'financial-report-test-csrf-secret-000000000000';
  process.env.SIGNED_URL_SECRET = 'financial-report-test-signed-url-secret-000000000000';
  process.env.MFA_ENCRYPTION_KEY = '2'.repeat(64);
  process.env.ADMIN_BOOTSTRAP_EMAIL = 'admin@humanitybridge.org';
  process.env.ADMIN_BOOTSTRAP_PASSWORD = 'BridgeAdmin#2026';
  process.env.SEED_COORDINATOR_PASSWORD = 'Coordinator#2026';

  const [{ createApiApp }, { seedIfEmpty }, { closeDb }] = await Promise.all([
    import('../backend/src/app/app'),
    import('../backend/src/database/seeds/seed'),
    import('../backend/src/database/index'),
  ]);

  let server: Server | undefined;
  try {
    await seedIfEmpty();
    const app = createApiApp();
    server = app.listen(0, '127.0.0.1');
    await new Promise<void>((resolve) => server?.once('listening', resolve));
    const address = server.address() as AddressInfo;
    const baseUrl = `http://127.0.0.1:${address.port}/api/v1`;

    const unauthenticated = await fetch(`${baseUrl}/admin/financial-reports`);
    assert.equal(unauthenticated.status, 401, 'Financial reports must require an authenticated administrator');

    const login = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: process.env.ADMIN_BOOTSTRAP_EMAIL,
        password: process.env.ADMIN_BOOTSTRAP_PASSWORD,
      }),
    });
    assert.equal(login.status, 200, 'The isolated bootstrap administrator should be able to sign in');
    const cookies = new CookieJar();
    cookies.capture(login);

    const today = new Date().toISOString().slice(0, 10);
    const reportResponse = await fetch(`${baseUrl}/admin/financial-reports?from=${today}&to=${today}`, {
      headers: { Cookie: cookies.header() },
    });
    assert.equal(reportResponse.status, 200);
    const report = await reportResponse.json() as {
      data: {
        byStatusAndCurrency: Array<{ status: string; currency: string; count: number; total: number }>;
        monthlyActivity: Array<{ month: string; status: string; count: number }>;
        distributions: { count: number; totalUsd: number };
        entries: Array<{ kind: string; reference: string; date: string | null; amount: number; currency: string }>;
      };
    };
    const confirmedUsd = report.data.byStatusAndCurrency.find((row) => row.status === 'CONFIRMED' && row.currency === 'USD');
    assert.deepEqual(confirmedUsd, { status: 'CONFIRMED', currency: 'USD', count: 4, total: 73150 });
    assert.ok(report.data.monthlyActivity.some((row) => row.status === 'CONFIRMED' && row.count === 4));
    assert.equal(report.data.entries.filter((row) => row.kind === 'VERIFIED_CONTRIBUTION').length, 4);
    assert.ok(report.data.entries.every((row) => row.reference && row.date && row.amount >= 0 && row.currency));
    assert.equal(JSON.stringify(report.data).includes('donorEmail'), false, 'Aggregates must not expose donor contact details');
    assert.equal(JSON.stringify(report.data).includes('donorName'), false, 'Aggregates must not expose donor identities');

    const futureDate = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const emptyRangeResponse = await fetch(`${baseUrl}/admin/financial-reports?from=${futureDate}&to=${futureDate}`, {
      headers: { Cookie: cookies.header() },
    });
    assert.equal(emptyRangeResponse.status, 200);
    const emptyRange = await emptyRangeResponse.json() as { data: { byStatusAndCurrency: unknown[]; monthlyActivity: unknown[] } };
    assert.deepEqual(emptyRange.data.byStatusAndCurrency, []);
    assert.deepEqual(emptyRange.data.monthlyActivity, []);

    const invalidRangeResponse = await fetch(`${baseUrl}/admin/financial-reports?from=2026-02-30&to=2026-03-01`, {
      headers: { Cookie: cookies.header() },
    });
    assert.equal(invalidRangeResponse.status, 400, 'Invalid calendar dates must be rejected');
    const reversedRangeResponse = await fetch(`${baseUrl}/admin/financial-reports?from=2026-12-04&to=2026-12-03`, {
      headers: { Cookie: cookies.header() },
    });
    assert.equal(reversedRangeResponse.status, 400, 'Reversed date ranges must be rejected');

    const settingsResponse = await fetch(`${baseUrl}/admin/settings`, { headers: { Cookie: cookies.header() } });
    assert.equal(settingsResponse.status, 200);
    const settings = await settingsResponse.json() as { data: Record<string, unknown> };
    assert.equal('messages' in settings.data, false, 'The settings response must not include unrelated contact messages');
  } finally {
    if (server) await new Promise<void>((resolve, reject) => server!.close((error) => error ? reject(error) : resolve()));
    await closeDb();
    await fs.rm(testDirectory, { recursive: true, force: true });
  }
}

test('financial reports aggregate safely, filter by date and preserve admin access controls', { timeout: 60_000 }, runFinancialReportsIntegration);
