import assert from 'node:assert/strict';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { ensureSqliteSchema } from '../backend/src/database/bootstrapSqlite';

test('SQLite bootstrap creates the core HumanityBridge SS schema and remains idempotent', () => {
  const sqlite = new DatabaseSync(':memory:');

  try {
    ensureSqliteSchema(sqlite);
    ensureSqliteSchema(sqlite);

    const tables = new Set(
      (sqlite.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as Array<{ name: string }>)
        .map((row) => row.name),
    );

    const requiredTables = [
      'users',
      'user_profiles',
      'user_sessions',
      'humanitarian_cases',
      'stories',
      'story_consents',
      'campaigns',
      'donations',
      'announcements',
      'articles',
      'cms_content',
      'communication_notes',
      'communication_events',
      'support_contributions',
      'community_comments',
      'audit_logs',
      'safeguarding_reports',
      'document_templates',
      'issued_documents',
      'document_verification_events',
    ];

    for (const table of requiredTables) {
      assert.ok(tables.has(table), `Required SQLite table is missing: ${table}`);
    }

    const cmsColumns = new Set(
      (sqlite.prepare('PRAGMA table_info(cms_content)').all() as Array<{ name: string }>)
        .map((column) => column.name),
    );
    for (const column of ['type', 'slug', 'title', 'body_json', 'status', 'published_at', 'deleted_at']) {
      assert.ok(cmsColumns.has(column), `Required CMS column is missing: ${column}`);
    }

    const integrity = sqlite.prepare('PRAGMA integrity_check').get() as { integrity_check: string };
    assert.equal(integrity.integrity_check, 'ok');
    assert.deepEqual(sqlite.prepare('PRAGMA foreign_key_check').all(), []);
  } finally {
    sqlite.close();
  }
});

test('SQLite bootstrap repairs legacy CMS publication references without replacing existing records', () => {
  const sqlite = new DatabaseSync(':memory:');
  try {
    sqlite.exec(`
      CREATE TABLE cms_content (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        type TEXT NOT NULL,
        slug TEXT NOT NULL,
        title TEXT NOT NULL,
        body_json TEXT NOT NULL,
        author_id INTEGER NOT NULL,
        status TEXT NOT NULL DEFAULT 'DRAFT',
        published_at TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      INSERT INTO cms_content (type, slug, title, body_json, author_id, status, created_at, updated_at)
      VALUES ('GENERAL_POST', 'existing-record', 'Existing publication', '{"type":"doc"}', 1, 'DRAFT', '2026-11-20T10:00:00.000Z', '2026-11-20T10:00:00.000Z');
    `);

    ensureSqliteSchema(sqlite);

    const [existing] = sqlite.prepare('SELECT id, title, publication_reference FROM cms_content').all() as Array<{
      id: number;
      title: string;
      publication_reference: string;
    }>;
    assert.equal(existing.id, 1);
    assert.equal(existing.title, 'Existing publication');
    assert.equal(existing.publication_reference, 'HBS-2026-000001');
    assert.ok(sqlite.prepare('PRAGMA index_list(cms_content)').all().some((index) =>
      (index as { name?: string }).name === 'ux_cms_content_publication_reference',
    ));
    assert.equal(sqlite.prepare('PRAGMA integrity_check').get()?.integrity_check, 'ok');
  } finally {
    sqlite.close();
  }
});
