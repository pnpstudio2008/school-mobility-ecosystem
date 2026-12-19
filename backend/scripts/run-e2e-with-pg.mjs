import { execSync, spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { startLocalPostgres } from './start-local-postgres.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendDir = path.resolve(__dirname, '..');

execSync(`"${process.execPath}" "${path.join(backendDir, 'node_modules/typescript/bin/tsc')}" -p tsconfig.test.json`, {
  cwd: backendDir,
  stdio: 'inherit',
});

const pgServer = await startLocalPostgres();
try {
  const adminClient = new pg.Client({
    host: '127.0.0.1',
    port: Number(process.env.PG_PORT || 5432),
    user: 'postgres',
    password: 'postgres',
    database: 'postgres',
  });
  await adminClient.connect();
  await adminClient.query(`DROP DATABASE IF EXISTS school_mobility_test WITH (FORCE)`);
  await adminClient.query(
    `CREATE DATABASE school_mobility_test WITH ENCODING 'UTF8' LC_COLLATE 'C' LC_CTYPE 'C' TEMPLATE template0`,
  );
  await adminClient.end();

  const exitCode = await new Promise((resolve) => {
    const child = spawn(
      process.execPath,
      ['--test', 'dist-test/test/ecosystem.e2e.js'],
      {
        cwd: backendDir,
        stdio: 'inherit',
        env: {
          ...process.env,
          DATABASE_URL: `postgresql://postgres:postgres@127.0.0.1:${process.env.PG_PORT || 5432}/school_mobility_test`,
        },
      },
    );
    child.on('exit', (code) => resolve(code ?? 1));
  });
  process.exitCode = exitCode;
} finally {
  if (pgServer) {
    await pgServer.stop();
  }
}
