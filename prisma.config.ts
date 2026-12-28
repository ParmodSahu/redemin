import 'dotenv/config';
import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'database/schema.prisma',
  migrations: { path: 'database/migrations', seed: 'tsx database/seed.ts' },
  // `prisma generate` does not need a live database, so a missing URL is fine at build time.
  datasource: { url: process.env.DIRECT_DATABASE_URL || process.env.DATABASE_URL || '' },
});
