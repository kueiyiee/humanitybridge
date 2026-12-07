import { env as processEnv } from 'node:process';
import os from 'node:os';
import path from 'node:path';

type Environment = Readonly<Record<string, string | undefined>>;

export function assertIsolatedTestDatabaseConfig(environment: Environment = processEnv): string {
  if (environment.NODE_ENV !== 'test') {
    throw new Error('Database seeding is permitted only with NODE_ENV=test and an isolated SQLite test database.');
  }
  if (environment.USE_MYSQL === 'true' || environment.DATABASE_URL?.trim().toLowerCase().startsWith('mysql:')) {
    throw new Error('Test execution is blocked: MySQL is not allowed as a test database target.');
  }

  const databasePath = environment.SQLITE_DB_PATH?.trim();
  if (!databasePath) {
    throw new Error('Test execution is blocked: SQLITE_DB_PATH must point to an isolated temporary database.');
  }

  const tempRoot = path.resolve(os.tmpdir());
  const resolvedPath = path.resolve(databasePath);
  const relativePath = path.relative(tempRoot, resolvedPath);
  if (!relativePath || path.isAbsolute(relativePath) || relativePath === '..' ||
    relativePath.startsWith(`..${path.sep}`)) {
    throw new Error('Test execution is blocked: the SQLite test database must be inside the operating system temporary directory.');
  }

  return resolvedPath;
}
