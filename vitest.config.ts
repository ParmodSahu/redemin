import { defineConfig } from 'vitest/config';

// Tests run against their own database, which is wiped each time. The name check below prevents accidents.
const url = process.env.TEST_DATABASE_URL ?? 'mysql://redenim:redenim@localhost:3306/redenim_test';
if (!/test/.test(new URL(url).pathname))
  throw new Error('TEST_DATABASE_URL must point to a database with "test" in its name.');

export default defineConfig({
  test: {
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 60_000,
    include: ['tests/{unit,integration}/**/*.test.ts'],
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: url,
      APP_URL: 'http://localhost:3000',
      RATE_LIMIT_DISABLED: 'true',
      TRUST_PROXY: '1',
      JWT_SECRET: 'test-secret-test-secret-test-secret-test',
      ENCRYPTION_KEY: '0'.repeat(64),
      RAZORPAY_KEY_ID: 'rzp_test_fake',
      RAZORPAY_KEY_SECRET: 'fake-secret',
      RAZORPAY_WEBHOOK_SECRET: 'fake-webhook-secret',
      RAZORPAY_BASE_URL: 'http://127.0.0.1:4599/v1',
      SMTP_HOST: '',
      GOOGLE_CLIENT_ID: '',
      CLOUDINARY_CLOUD_NAME: '',
      SHIPROCKET_EMAIL: '',
    },
  },
});
