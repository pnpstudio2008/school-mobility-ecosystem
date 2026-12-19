import { execSync } from 'node:child_process';
import pg from 'pg';
import { startLocalPostgres } from './start-local-postgres.mjs';

const srv = await startLocalPostgres();
try {
  execSync('node node_modules/tsx/dist/cli.mjs src/database/migrate.ts', { stdio: 'inherit' });
  const pool = new pg.Pool({
    connectionString: process.env.DATABASE_URL || 'postgresql://postgres:postgres@127.0.0.1:5432/school_mobility',
  });
  const res = await pool.query(
    "SELECT table_name FROM information_schema.tables WHERE table_schema='public' ORDER BY table_name",
  );
  console.log(`TABLES (${res.rowCount}):`, res.rows.map((r) => r.table_name).join(', '));
  const dist = await pool.query(
    'SELECT round(haversine_meters(23.0225, 72.5714, 23.0230, 72.5714)::numeric, 2) AS meters',
  );
  console.log('HAVERSINE TEST:', dist.rows[0]);
  await pool.end();
} finally {
  if (srv) await srv.stop();
}
