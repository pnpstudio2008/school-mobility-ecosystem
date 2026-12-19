import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { Pool } from 'pg';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

export async function runMigrations(pool?: Pool) {
  const ownPool = !pool;
  const dbPool =
    pool ||
    new Pool({
      connectionString:
        process.env.DATABASE_URL ||
        'postgresql://postgres:postgres@127.0.0.1:5432/school_mobility',
    });

  try {
    const candidatePaths = [
      path.join(__dirname, 'schema.sql'),
      path.resolve(process.cwd(), 'src/database/schema.sql'),
    ];
    const schemaPath = candidatePaths.find((p) => fs.existsSync(p));
    if (!schemaPath) {
      throw new Error(`schema.sql not found in ${candidatePaths.join(', ')}`);
    }
    const sql = fs.readFileSync(schemaPath, 'utf8');
    await dbPool.query(sql);
    console.log('[DB] Applied schema.sql (18 tables + spatial functions + immutable audit/event triggers)');
  } finally {
    if (ownPool) {
      await dbPool.end();
    }
  }
}

if (require.main === module) {
  runMigrations()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('[DB] Migration failed:', err);
      process.exit(1);
    });
}
