import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import { razorpayWebhook } from './controllers/order.controller.js';
import { prisma } from './lib/prisma.js';
import { uploadsDir } from './lib/storage.js';
import { csrfProtection, loadUser, originAllowed } from './middleware/auth.js';
import { errorHandler, notFoundHandler } from './middleware/errors.js';
import { generalLimit } from './middleware/limits.js';
import { adminRoutes } from './routes/admin.routes.js';
import { authRoutes } from './routes/auth.routes.js';
import { shopRoutes } from './routes/shop.routes.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', env.TRUST_PROXY);
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'same-site' } }));
  app.use(
    cors({
      origin: (origin, done) => done(null, originAllowed(origin) ? (origin ?? false) : false),
      credentials: true,
    }),
  );

  app.get('/api/health', async (_req, res) => {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: 'ok' });
  });
  // The webhook needs the exact bytes Razorpay signed, so it is mounted before the JSON parser and CSRF check.
  app.post('/api/webhooks/razorpay', express.raw({ type: '*/*', limit: '1mb' }), razorpayWebhook);
  app.use('/api/uploads', express.static(uploadsDir, { index: false, maxAge: '30d', immutable: true }));

  app.use('/api', generalLimit, (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  app.use(express.json({ limit: '300kb' }), cookieParser(), loadUser, csrfProtection);
  app.use('/api/auth', authRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api', shopRoutes);
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
