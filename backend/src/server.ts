import { createApp } from './app.js';
import { env, integrations } from './config/env.js';
import { prisma } from './lib/prisma.js';
import { startJobs } from './services/jobs.js';

const server = createApp().listen(env.PORT, () => {
  console.log(`API listening on http://localhost:${env.PORT}`);
  const missing = (['razorpay', 'cloudinary', 'smtp', 'google'] as const).filter((k) => !integrations[k]);
  if (missing.length) console.log(`Not configured (features limited): ${missing.join(', ')}`);
});
const stopJobs = startJobs();

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    stopJobs();
    server.close(() => void prisma.$disconnect().then(() => process.exit(0)));
    setTimeout(() => process.exit(1), 10_000).unref();
  });
}
