import 'dotenv/config';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { db } from '../backend/src/database/index.ts';
import { sql } from 'drizzle-orm';

const mysqlDb = db as any;

const migrationWhen = 1796323407351;
const migrationFile = resolve('database/migrations/0015_plain_puff_adder.sql');

async function main() {
  const hash = createHash('sha256').update(await readFile(migrationFile)).digest('hex');
  const history = await mysqlDb.execute(sql`SELECT hash, created_at FROM __drizzle_migrations ORDER BY created_at DESC LIMIT 1`);
  const [last] = history[0] as Array<{ hash: string; created_at: number | string }>;
  if (Number(last?.created_at) === migrationWhen && last.hash === hash) {
    console.log('Migration 0015 is already recorded.');
    return;
  }
  if (Number(last?.created_at) !== 1796242800000) {
    throw new Error('Migration history is not at the expected pre-0015 checkpoint; no changes were made.');
  }

  const [columnRows] = await mysqlDb.execute(sql`
    SELECT table_name, COUNT(*) AS column_count FROM information_schema.columns
    WHERE table_schema=DATABASE() AND table_name IN ('support_contributions','community_comments')
    GROUP BY table_name
  `);
  const counts = new Map((columnRows as Array<{ table_name: string; column_count: number | string }>).map((row) => [row.table_name, Number(row.column_count)]));
  if (counts.get('support_contributions') !== 37 || counts.get('community_comments') !== 16) {
    throw new Error('Migration 0015 table definitions are incomplete; no migration history was changed.');
  }

  const indexNames = new Set((await mysqlDb.execute(sql`
    SELECT DISTINCT index_name FROM information_schema.statistics
    WHERE table_schema=DATABASE() AND table_name IN ('support_contributions','community_comments')
  `))[0].map((row: any) => String(row.index_name)));
  const requiredIndexes = [
    'ux_support_contributions_reference','ux_support_contributions_submission_key','ux_support_contributions_donation_reference','ux_support_contributions_payment_reference',
    'ix_support_contributions_status','ix_support_contributions_campaign','ix_support_contributions_case','ix_support_contributions_story',
    'ux_community_comments_submission_key','ix_community_comments_status','ix_community_comments_story','ix_community_comments_case','ix_community_comments_campaign',
  ];
  if (requiredIndexes.some((name) => !indexNames.has(name))) {
    throw new Error('Migration 0015 indexes are incomplete; no migration history was changed.');
  }

  const [foreignKeyRows] = await mysqlDb.execute(sql`
    SELECT table_name, constraint_name, delete_rule FROM information_schema.referential_constraints
    WHERE constraint_schema=DATABASE() AND table_name IN ('support_contributions','community_comments')
  `);
  const foreignKeys = new Map((foreignKeyRows as Array<{ table_name: string; constraint_name: string; delete_rule: string }>).map((row) => [`${row.table_name}:${row.constraint_name}`, row.delete_rule]));
  const requiredForeignKeys = [
    'support_contributions:support_contributions_story_id_stories_id_fk',
    'support_contributions:support_contributions_case_id_humanitarian_cases_id_fk',
    'support_contributions:support_contributions_campaign_id_campaigns_id_fk',
    'support_contributions:support_contributions_reviewed_by_users_id_fk',
    'community_comments:community_comments_story_id_stories_id_fk',
    'community_comments:community_comments_case_id_humanitarian_cases_id_fk',
    'community_comments:community_comments_campaign_id_campaigns_id_fk',
    'community_comments:community_comments_moderated_by_users_id_fk',
  ];
  if (requiredForeignKeys.some((key) => foreignKeys.get(key) !== 'NO ACTION')) {
    throw new Error('Migration 0015 foreign keys are incomplete or could delete moderation history; no migration history was changed.');
  }

  await mysqlDb.execute(sql`INSERT INTO __drizzle_migrations (hash, created_at) VALUES (${hash}, ${migrationWhen})`);
  console.log('Verified the complete additive 0015 schema and reconciled its migration history entry.');
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'Migration history reconciliation failed.');
  process.exitCode = 1;
}).finally(async () => {
  await mysqlDb.$client?.end?.();
});
