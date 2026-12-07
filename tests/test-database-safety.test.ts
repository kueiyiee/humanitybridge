import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { assertIsolatedTestDatabaseConfig } from '../backend/src/database/testSafety';

test('test database guard requires a temporary SQLite target and rejects MySQL', () => {
  const isolatedPath = path.join(os.tmpdir(), 'humanitybridge-acceptance-check', 'acceptance.sqlite');
  assert.equal(assertIsolatedTestDatabaseConfig({
    NODE_ENV: 'test',
    USE_MYSQL: 'false',
    DATABASE_URL: '',
    SQLITE_DB_PATH: isolatedPath,
  }), path.resolve(isolatedPath));

  assert.throws(() => assertIsolatedTestDatabaseConfig({
    NODE_ENV: 'test',
    USE_MYSQL: 'true',
    DATABASE_URL: '',
    SQLITE_DB_PATH: isolatedPath,
  }), /MySQL is not allowed/);
  assert.throws(() => assertIsolatedTestDatabaseConfig({
    NODE_ENV: 'test',
    USE_MYSQL: 'false',
    DATABASE_URL: 'mysql:\/\/user:secret@localhost/humanitybridge',
    SQLITE_DB_PATH: isolatedPath,
  }), /MySQL is not allowed/);
  assert.throws(() => assertIsolatedTestDatabaseConfig({
    NODE_ENV: 'test',
    USE_MYSQL: 'false',
    SQLITE_DB_PATH: path.resolve('data', 'humanitybridge.db'),
  }), /temporary directory/);
  assert.throws(() => assertIsolatedTestDatabaseConfig({
    NODE_ENV: 'development',
    SQLITE_DB_PATH: isolatedPath,
  }), /NODE_ENV=test/);
});
