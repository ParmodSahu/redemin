import { rateLimit } from 'express-rate-limit';
import { env } from '../config/env.js';

const limiter = (minutes: number, limit: number, message = 'Too many requests. Please wait a moment and try again.') =>
  rateLimit({
    windowMs: minutes * 60_000,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip: () => env.RATE_LIMIT_DISABLED,
    message: { error: { code: 'RATE_LIMITED', message } },
  });

export const generalLimit = limiter(1, 300);
export const authLimit = limiter(15, 20, 'Too many attempts. Please wait 15 minutes and try again.');
export const emailLimit = limiter(60, 8, 'Too many requests. Please try again in an hour.');
export const formLimit = limiter(60, 10, 'You have sent several messages already. Please try again later.');
export const orderLimit = limiter(10, 20);
export const trackLimit = limiter(15, 20);
