import { execSync, spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startLocalPostgres } from './start-local-postgres.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendDir = path.resolve(__dirname, '..');

const pgServer = await startLocalPostgres();

execSync(`"${process.execPath}" "${path.join(backendDir, 'node_modules/@nestjs/cli/bin/nest.js')}" build -p tsconfig.build.json`, {
  cwd: backendDir,
  stdio: 'inherit',
});

const runTsx = (args) =>
  new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(backendDir, 'node_modules/tsx/dist/cli.mjs'), ...args], {
      cwd: backendDir,
      stdio: 'inherit',
    });
    child.on('exit', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`tsx ${args.join(' ')} exited with code ${code}`));
    });
  });

await runTsx(['src/database/migrate.ts']);
await runTsx(['src/database/seed.ts']);

const serverProc = spawn(
  process.execPath,
  [path.join(backendDir, 'dist/main.js')],
  {
    cwd: backendDir,
    stdio: 'inherit',
  },
);

const shutdown = async () => {
  serverProc.kill('SIGTERM');
  if (pgServer) {
    await pgServer.stop();
  }
  process.exit(0);
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
serverProc.on('exit', async (code) => {
  if (pgServer) {
    await pgServer.stop();
  }
  process.exit(code ?? 0);
});
