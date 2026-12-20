import { spawn } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';

const apiPort = process.env.API_PORT || '3080';

const api = spawn(process.execPath, ['server/index.js'], {
  stdio: 'inherit',
  env: { ...process.env, PORT: apiPort, NODE_ENV: 'development' },
});

const viteCli = path.resolve('node_modules', 'vite', 'bin', 'vite.js');
const client = spawn(process.execPath, [viteCli], {
  stdio: 'inherit',
  env: { ...process.env, API_PORT: apiPort },
});

function shutdown() {
  api.kill();
  client.kill();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
