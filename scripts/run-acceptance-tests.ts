import { randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

function randomTestPassword(): string {
  return `Acceptance#${randomBytes(32).toString('hex')}`;
}

async function runAcceptanceTests(): Promise<number> {
  const testDirectory = await mkdtemp(path.join(os.tmpdir(), 'humanitybridge-acceptance-'));
  const databasePath = path.join(testDirectory, 'acceptance.sqlite');
  const adminPassword = randomTestPassword();
  const coordinatorPassword = randomTestPassword();
  const environment = {
    ...process.env,
    NODE_ENV: 'test',
    USE_MYSQL: 'false',
    DATABASE_URL: '',
    SQLITE_DB_PATH: databasePath,
    PUBLIC_MEDIA_DIR: path.join(testDirectory, 'public'),
    PRIVATE_STORAGE_DIR: path.join(testDirectory, 'private'),
    DISABLE_HMR: 'true',
    ADMIN_BOOTSTRAP_EMAIL: 'acceptance-admin@humanitybridge.test',
    ADMIN_BOOTSTRAP_PASSWORD: adminPassword,
    SEED_COORDINATOR_PASSWORD: coordinatorPassword,
    COORDINATOR_TEST_PASSWORD: coordinatorPassword,
    SESSION_SECRET: randomBytes(32).toString('hex'),
    CSRF_SECRET: randomBytes(32).toString('hex'),
    SIGNED_URL_SECRET: randomBytes(32).toString('hex'),
    MFA_ENCRYPTION_KEY: randomBytes(32).toString('hex'),
  };

  try {
    await new Promise<void>((resolve, reject) => {
      const child = spawn(
        process.execPath,
        ['--import', 'tsx', 'tests/acceptance.test.ts'],
        { cwd: process.cwd(), env: environment, stdio: 'inherit' },
      );
      child.once('error', reject);
      child.once('exit', (code, signal) => {
        if (signal) {
          reject(new Error(`Acceptance tests stopped by ${signal}.`));
          return;
        }
        if (code !== 0) {
          reject(new Error(`Acceptance tests failed with exit code ${code ?? 'unknown'}.`));
          return;
        }
        resolve();
      });
    });
    return 0;
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    return 1;
  } finally {
    await rm(testDirectory, { recursive: true, force: true });
  }
}

runAcceptanceTests().then((exitCode) => {
  process.exitCode = exitCode;
});
