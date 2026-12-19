import EmbeddedPostgres from 'embedded-postgres';
import pg from 'pg';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendDir = path.resolve(__dirname, '..');
dotenv.config({ path: path.join(backendDir, '.env') });

const port = Number(process.env.PG_PORT || 5432);
const dataDir = path.resolve(backendDir, process.env.PG_DATA_DIR || '.pgdata');
const dbName = 'school_mobility';

async function isPortOpen() {
  const client = new pg.Client({
    connectionString: process.env.DATABASE_URL || `postgresql://postgres:postgres@127.0.0.1:${port}/${dbName}`,
    connectionTimeoutMillis: 1500,
  });
  try {
    await client.connect();
    await client.end();
    return true;
  } catch {
    return false;
  }
}

export async function startLocalPostgres() {
  if (await isPortOpen()) {
    console.log(`[DB] PostgreSQL already reachable on port ${port}`);
    return null;
  }

  fs.mkdirSync(dataDir, { recursive: true });
  const pgServer = new EmbeddedPostgres({
    databaseDir: dataDir,
    user: 'postgres',
    password: 'postgres',
    port,
    persistent: true,
  });

  console.log(`[DB] Starting local PostgreSQL 17 server in ${dataDir} on port ${port}...`);
  await pgServer.initialise().catch((err) => {
    // If already initialised, embedded-postgres throws if dataDir already has PG_VERSION
    if (!fs.existsSync(path.join(dataDir, 'PG_VERSION'))) {
      throw err;
    }
  });
  await pgServer.start();

  // Ensure target database exists
  const adminClient = new pg.Client({
    host: '127.0.0.1',
    port,
    user: 'postgres',
    password: 'postgres',
    database: 'postgres',
  });
  await adminClient.connect();
  const exists = await adminClient.query(`SELECT 1 FROM pg_database WHERE datname = $1`, [dbName]);
  if (exists.rowCount === 0) {
    await adminClient.query(`CREATE DATABASE ${dbName} WITH ENCODING 'UTF8' LC_COLLATE 'C' LC_CTYPE 'C' TEMPLATE template0`);
    console.log(`[DB] Created UTF-8 database '${dbName}'`);
  }
  await adminClient.end();
  console.log(`[DB] Local PostgreSQL 17 is ready on postgresql://postgres:postgres@127.0.0.1:${port}/${dbName}`);
  return pgServer;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const server = await startLocalPostgres();
  if (server) {
    const shutdown = async () => {
      console.log('[DB] Stopping local PostgreSQL...');
      await server.stop();
      process.exit(0);
    };
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
  }
}
