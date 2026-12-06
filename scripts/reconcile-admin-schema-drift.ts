import 'dotenv/config';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { db } from '../backend/src/database/index.ts';
import { sql } from 'drizzle-orm';

const mysqlDb = db as any;

const migrationTag = '0014_communication_centre.sql';
const migrationWhen = 1796242800000;
const migrationPath = resolve('database/migrations', migrationTag);

async function rows<T extends Record<string, unknown>>(query: ReturnType<typeof sql>): Promise<T[]> {
  const [result] = await mysqlDb.execute(query);
  return result as T[];
}

async function main() {
  const file = await readFile(migrationPath);
  const expectedHash = createHash('sha256').update(file).digest('hex');
  const ledger = await rows<{ hash: string; created_at: number | string | null }>(
    sql`SELECT hash, created_at FROM __drizzle_migrations ORDER BY created_at DESC LIMIT 1`,
  );
  const journalEntry = await rows<{ tag: string; journal_when: number }>(
    sql`SELECT ${migrationTag} AS tag, ${migrationWhen} AS journal_when`,
  );
  if (journalEntry[0]?.tag !== migrationTag || Number(journalEntry[0]?.journal_when) !== migrationWhen) {
    throw new Error('Migration journal metadata did not match the reviewed recovery target.');
  }
  if (ledger[0] && Number(ledger[0].created_at) >= migrationWhen) {
    if (Number(ledger[0].created_at) === migrationWhen && ledger[0].hash === expectedHash) {
      console.log('Migration 0014 is already recorded; no reconciliation is needed.');
      return;
    }
    throw new Error('Migration history is not at the expected pre-0014 checkpoint; no changes were made.');
  }

  const expectedColumns: Record<string, string[]> = {
    volunteer_applications: ['reference_code','country','areas_of_interest','experience','consent','priority','assigned_admin_id','submission_key','received_at','read_at','assigned_at','reviewed_at','responded_at','resolved_at','closed_at','archived_at','last_updated_at'],
    partnership_enquiries: ['reference_code','phone','country','partnership_category','expected_contribution','priority','assigned_admin_id','submission_key','received_at','read_at','assigned_at','reviewed_at','responded_at','resolved_at','closed_at','archived_at','last_updated_at'],
    contact_messages: ['reference_code','phone','category','priority','assigned_admin_id','submission_key','received_at','read_at','assigned_at','reviewed_at','responded_at','resolved_at','closed_at','archived_at','last_updated_at'],
    communication_notes: ['id','record_type','record_id','note','author_id','created_at'],
    communication_events: ['id','record_type','record_id','event_type','actor_id','details','created_at'],
  };
  const columnRows = await rows<{ table_name: string; column_name: string }>(sql`
    SELECT table_name, column_name FROM information_schema.columns
    WHERE table_schema = DATABASE()
      AND table_name IN ('volunteer_applications','partnership_enquiries','contact_messages','communication_notes','communication_events')
  `);
  const actualColumns = new Map<string, Set<string>>();
  for (const row of columnRows) {
    if (!actualColumns.has(row.table_name)) actualColumns.set(row.table_name, new Set());
    actualColumns.get(row.table_name)!.add(row.column_name);
  }
  for (const [table, columns] of Object.entries(expectedColumns)) {
    const actual = actualColumns.get(table);
    if (!actual || columns.some((column) => !actual.has(column))) {
      throw new Error(`Migration 0014 is only partially present: required columns are missing from ${table}; no changes were made.`);
    }
  }

  const duplicates = await rows<{ duplicate_rows: number }>(sql`
    SELECT COALESCE(SUM(duplicate_rows), 0) AS duplicate_rows FROM (
      SELECT GREATEST(COUNT(*) - 1, 0) AS duplicate_rows FROM volunteer_applications WHERE submission_key IS NOT NULL GROUP BY submission_key HAVING COUNT(*) > 1
      UNION ALL SELECT GREATEST(COUNT(*) - 1, 0) FROM partnership_enquiries WHERE submission_key IS NOT NULL GROUP BY submission_key HAVING COUNT(*) > 1
      UNION ALL SELECT GREATEST(COUNT(*) - 1, 0) FROM contact_messages WHERE submission_key IS NOT NULL GROUP BY submission_key HAVING COUNT(*) > 1
    ) duplicate_keys
  `);
  if (Number(duplicates[0]?.duplicate_rows || 0) > 0) {
    throw new Error('Migration 0014 unique submission-key indexes would conflict with existing records; no changes were made.');
  }

  const orphanRows = await rows<{ orphan_rows: number }>(sql`
    SELECT COALESCE(SUM(orphan_rows), 0) AS orphan_rows FROM (
      SELECT COUNT(*) orphan_rows FROM volunteer_applications v LEFT JOIN users u ON v.assigned_admin_id=u.id WHERE v.assigned_admin_id IS NOT NULL AND u.id IS NULL
      UNION ALL SELECT COUNT(*) FROM partnership_enquiries v LEFT JOIN users u ON v.assigned_admin_id=u.id WHERE v.assigned_admin_id IS NOT NULL AND u.id IS NULL
      UNION ALL SELECT COUNT(*) FROM contact_messages v LEFT JOIN users u ON v.assigned_admin_id=u.id WHERE v.assigned_admin_id IS NOT NULL AND u.id IS NULL
      UNION ALL SELECT COUNT(*) FROM communication_notes n LEFT JOIN users u ON n.author_id=u.id WHERE n.author_id IS NOT NULL AND u.id IS NULL
      UNION ALL SELECT COUNT(*) FROM communication_events e LEFT JOIN users u ON e.actor_id=u.id WHERE e.actor_id IS NOT NULL AND u.id IS NULL
    ) orphaned
  `);
  if (Number(orphanRows[0]?.orphan_rows || 0) > 0) {
    throw new Error('Migration 0014 foreign keys would orphan existing references; no changes were made.');
  }

  const existingIndexes = await rows<{ table_name: string; index_name: string }>(sql`
    SELECT DISTINCT table_name, index_name FROM information_schema.statistics
    WHERE table_schema = DATABASE() AND table_name IN ('volunteer_applications','partnership_enquiries','contact_messages','communication_notes','communication_events')
  `);
  const indexSet = new Set(existingIndexes.map((item) => `${item.table_name}:${item.index_name}`));
  const existingConstraints = await rows<{ table_name: string; constraint_name: string }>(sql`
    SELECT table_name, constraint_name FROM information_schema.table_constraints
    WHERE constraint_schema = DATABASE() AND constraint_type = 'FOREIGN KEY'
      AND table_name IN ('volunteer_applications','partnership_enquiries','contact_messages','communication_notes','communication_events')
  `);
  const constraintSet = new Set(existingConstraints.map((item) => `${item.table_name}:${item.constraint_name}`));

  const indexes = [
    ['communication_notes', 'ix_communication_notes_record', 'record_type, record_id', false],
    ['communication_events', 'ix_communication_events_record', 'record_type, record_id', false],
    ['volunteer_applications', 'ux_volunteer_applications_submission_key', 'submission_key', true],
    ['partnership_enquiries', 'ux_partnership_enquiries_submission_key', 'submission_key', true],
    ['contact_messages', 'ux_contact_messages_submission_key', 'submission_key', true],
  ] as const;
  for (const [table, name, columns, unique] of indexes) {
    if (!indexSet.has(`${table}:${name}`)) {
      await mysqlDb.execute(sql.raw(`CREATE ${unique ? 'UNIQUE ' : ''}INDEX \`${name}\` ON \`${table}\` (${columns})`));
    }
  }

  const foreignKeys = [
    ['volunteer_applications','volunteer_applications_assigned_admin_id_users_id_fk','assigned_admin_id'],
    ['partnership_enquiries','partnership_enquiries_assigned_admin_id_users_id_fk','assigned_admin_id'],
    ['contact_messages','contact_messages_assigned_admin_id_users_id_fk','assigned_admin_id'],
    ['communication_notes','communication_notes_author_id_users_id_fk','author_id'],
    ['communication_events','communication_events_actor_id_users_id_fk','actor_id'],
  ] as const;
  for (const [table, name, column] of foreignKeys) {
    if (!constraintSet.has(`${table}:${name}`)) {
      await mysqlDb.execute(sql.raw(`ALTER TABLE \`${table}\` ADD CONSTRAINT \`${name}\` FOREIGN KEY (\`${column}\`) REFERENCES \`users\`(\`id\`) ON DELETE NO ACTION ON UPDATE NO ACTION`));
    }
  }

  await mysqlDb.execute(sql`INSERT INTO __drizzle_migrations (hash, created_at) VALUES (${expectedHash}, ${migrationWhen})`);
  console.log('Completed the missing additive indexes and foreign keys for migration 0014 and recorded its reviewed hash.');
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'Schema reconciliation failed.');
  process.exitCode = 1;
}).finally(async () => {
  await mysqlDb.$client?.end?.();
});
