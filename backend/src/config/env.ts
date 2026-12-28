import { config } from 'dotenv';
import { z } from 'zod';

// Works whether the process starts from the repository root or from backend/.
config({ path: ['.env', '../.env'], quiet: true });

const optional = z
  .string()
  .trim()
  .optional()
  .transform((v) => v || undefined);

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(4000),
  APP_URL: z.string().url().default('http://localhost:3000'),
  CORS_ORIGINS: z.string().default(''),
  TRUST_PROXY: z.coerce.number().int().min(0).default(1),
  DATABASE_URL: z
    .string()
    .regex(/^mysql:\/\/[^/]+\/[^/?]+/, 'DATABASE_URL must look like mysql://user:password@host:3306/database'),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  ENCRYPTION_KEY: z.string().regex(/^[0-9a-f]{64}$/i, 'ENCRYPTION_KEY must be 64 hex characters'),
  RAZORPAY_KEY_ID: optional,
  RAZORPAY_KEY_SECRET: optional,
  RAZORPAY_WEBHOOK_SECRET: optional,
  RAZORPAY_BASE_URL: z.string().url().default('https://api.razorpay.com/v1'),
  CLOUDINARY_CLOUD_NAME: optional,
  CLOUDINARY_API_KEY: optional,
  CLOUDINARY_API_SECRET: optional,
  SMTP_HOST: optional,
  SMTP_PORT: z.coerce.number().default(587),
  SMTP_USER: optional,
  SMTP_PASS: optional,
  MAIL_FROM: z.string().default('ReDenim <no-reply@example.com>'),
  GOOGLE_CLIENT_ID: optional,
  GOOGLE_CLIENT_SECRET: optional,
  SHIPROCKET_EMAIL: optional,
  SHIPROCKET_PASSWORD: optional,
  SHIPROCKET_PICKUP_PIN: optional,
  RATE_LIMIT_DISABLED: z
    .string()
    .optional()
    .transform((v) => v === 'true'),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:');
  for (const issue of parsed.error.issues) console.error(`  ${issue.path.join('.')}: ${issue.message}`);
  process.exit(1);
}

export const env = parsed.data;
export const isProd = env.NODE_ENV === 'production';

if (isProd) {
  const problems: string[] = [];
  if (env.RAZORPAY_BASE_URL !== 'https://api.razorpay.com/v1')
    problems.push('RAZORPAY_BASE_URL may only be changed outside production');
  if (env.RATE_LIMIT_DISABLED) problems.push('RATE_LIMIT_DISABLED may not be set in production');
  if (!env.APP_URL.startsWith('https://') && !env.APP_URL.startsWith('http://localhost'))
    problems.push('APP_URL must use https in production');
  if (/change-?me/i.test(env.JWT_SECRET)) problems.push('JWT_SECRET is still the example value');
  if (env.RAZORPAY_KEY_ID && !env.RAZORPAY_WEBHOOK_SECRET)
    problems.push('RAZORPAY_WEBHOOK_SECRET is required when Razorpay is configured');
  if (problems.length) {
    console.error(problems.join('\n'));
    process.exit(1);
  }
}

export const integrations = {
  razorpay: Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET),
  razorpayLive: Boolean(env.RAZORPAY_KEY_ID?.startsWith('rzp_live_')),
  cloudinary: Boolean(env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET),
  smtp: Boolean(env.SMTP_HOST),
  google: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
  shiprocket: Boolean(env.SHIPROCKET_EMAIL && env.SHIPROCKET_PASSWORD && env.SHIPROCKET_PICKUP_PIN),
};
