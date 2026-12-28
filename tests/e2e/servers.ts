import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { rmSync } from 'node:fs';
import path from 'node:path';
import { FakeRazorpay } from '../fake-razorpay.js';
import { rebuildDatabase } from '../reset-database.js';

const DATABASE_URL = process.env.TEST_DATABASE_URL ?? 'mysql://redenim:redenim@localhost:3306/redenim_test';
const env = {
  ...process.env,
  DATABASE_URL,
  PORT: '4100',
  APP_URL: 'http://localhost:3100',
  API_URL: 'http://localhost:4100',
  NEXT_DIST_DIR: '.next-e2e',
  JWT_SECRET: 'e2e-secret-e2e-secret-e2e-secret-e2e',
  ENCRYPTION_KEY: '1'.repeat(64),
  RATE_LIMIT_DISABLED: 'true',
  RAZORPAY_KEY_ID: 'rzp_test_fake',
  RAZORPAY_KEY_SECRET: 'fake-secret',
  RAZORPAY_WEBHOOK_SECRET: 'fake-webhook-secret',
  RAZORPAY_BASE_URL: 'http://127.0.0.1:4598/v1',
  SMTP_HOST: '',
  CLOUDINARY_CLOUD_NAME: '',
  GOOGLE_CLIENT_ID: '',
  SHIPROCKET_EMAIL: '',
  ADMIN_EMAIL: 'admin@example.com',
  ADMIN_NAME: 'Admin Person',
  ADMIN_PASSWORD: 'an-admin-passphrase',
};
await rebuildDatabase(DATABASE_URL);
rmSync('backend/.outbox', { recursive: true, force: true });
await new FakeRazorpay().start(4598);

const bin = (name: string) => path.resolve('node_modules/.bin', name + (process.platform === 'win32' ? '.cmd' : ''));
const opts = (NODE_ENV: 'development' | 'production', cwd = '.') => ({
  cwd,
  env: { ...env, NODE_ENV },
  stdio: 'inherit' as const,
  shell: process.platform === 'win32',
});
for (const script of ['seed', 'create-admin'])
  if (spawnSync(bin('tsx'), [`database/${script}.ts`], opts('development')).status) process.exit(1);
const children: ChildProcess[] = [spawn(bin('tsx'), ['backend/src/server.ts'], opts('development'))];
for (let i = 0; i < 60 && !(await fetch('http://localhost:4100/api/health').catch(() => null))?.ok; i++)
  await new Promise((r) => setTimeout(r, 500));
if (spawnSync(bin('next'), ['build'], opts('production', 'frontend')).status) process.exit(1);
children.push(spawn(bin('next'), ['start', '-p', '3100'], opts('production', 'frontend')));
const stop = () => {
  children.forEach((c) => c.kill());
  process.exit(0);
};
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
