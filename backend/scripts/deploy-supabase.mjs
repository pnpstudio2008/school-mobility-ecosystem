import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../..');

const connectionString = process.argv[2] || process.env.SUPABASE_DB_URL || process.env.DATABASE_URL;
if (!connectionString) {
  console.error('Usage: node backend/scripts/deploy-supabase.mjs "postgresql://postgres.<ref>:<password>@<host>:5432/postgres"');
  process.exit(1);
}

const schemaPath = path.join(rootDir, 'supabase/migrations/001_schema_and_rpcs.sql');
const seedPath = path.join(rootDir, 'supabase/seed.sql');

const schemaSql = fs.readFileSync(schemaPath, 'utf8');
const seedSql = fs.readFileSync(seedPath, 'utf8');

const isLocal = /localhost|127\.0\.0\.1/.test(connectionString);
const client = new pg.Client({
  connectionString,
  ssl: isLocal ? false : { rejectUnauthorized: false },
});

try {
  console.log('[Deploy] Connecting to PostgreSQL...');
  await client.connect();

  console.log('[Deploy] Applying supabase/migrations/001_schema_and_rpcs.sql...');
  await client.query(schemaSql);

  console.log('[Deploy] Applying supabase/seed.sql...');
  await client.query(seedSql);

  const check = await client.query(`
    SELECT
      (SELECT COUNT(*)::int FROM public.schools) AS schools,
      (SELECT COUNT(*)::int FROM public.students) AS students,
      (SELECT COUNT(*)::int FROM public.routes) AS routes,
      (SELECT COUNT(*)::int FROM public.users) AS users
  `);
  console.log('[Deploy] Verified row counts:', check.rows[0]);
  console.log('[Deploy] Supabase schema, RLS, 14 RPCs, and pilot seed deployed successfully.');
} finally {
  await client.end().catch(() => {});
}
