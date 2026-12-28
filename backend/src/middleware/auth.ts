import type { CookieOptions, NextFunction, Request, Response } from 'express';
import { env, isProd } from '../config/env.js';
import { ACCESS_SECONDS, verifyAccess } from '../services/auth.service.js';
import { hmacHex, randomToken, safeEqual } from '../utils/crypto.js';
import { forbidden, unauthorized } from '../utils/errors.js';

declare global {
  namespace Express {
    interface Request {
      user?: { id: string; email: string; fullName: string; role: 'CUSTOMER' | 'ADMIN'; sessionId: string };
    }
  }
}

const base: CookieOptions = {
  httpOnly: true,
  sameSite: 'lax',
  secure: isProd && env.APP_URL.startsWith('https'),
  path: '/',
};
export const COOKIE = { access: 'rd_at', refresh: 'rd_rt', csrf: 'rd_csrf', google: 'rd_go' };

export function setAuthCookies(
  res: Response,
  s: { access: string; refresh: string | null; remember: boolean; expiresAt: Date },
) {
  res.cookie(COOKIE.access, s.access, { ...base, maxAge: ACCESS_SECONDS * 1000 });
  // Without "Remember me" the cookie has no expiry, so it disappears when the browser closes.
  if (s.refresh)
    res.cookie(COOKIE.refresh, s.refresh, { ...base, path: '/api/auth', ...(s.remember && { expires: s.expiresAt }) });
}
export function clearAuthCookies(res: Response) {
  res.clearCookie(COOKIE.access, base);
  res.clearCookie(COOKIE.refresh, { ...base, path: '/api/auth' });
}
export const shortCookie = { ...base, path: '/api/auth', maxAge: 600_000 };

/** Attaches the signed-in user if there is one. Never rejects. */
export async function loadUser(req: Request, _res: Response, next: NextFunction) {
  const token = req.cookies?.[COOKIE.access];
  if (typeof token === 'string') {
    const session = await verifyAccess(token).catch((err) => {
      if (String(err?.code ?? '').startsWith('ERR_J')) return null; // expired or malformed token
      throw err;
    });
    if (session)
      req.user = {
        id: session.user.id,
        email: session.user.email,
        fullName: session.user.fullName,
        role: session.user.role.name,
        sessionId: session.id,
      };
  }
  next();
}
export function requireUser(req: Request, _res: Response, next: NextFunction) {
  next(req.user ? undefined : unauthorized());
}
export function requireAdmin(req: Request, _res: Response, next: NextFunction) {
  next(!req.user ? unauthorized() : req.user.role !== 'ADMIN' ? forbidden() : undefined);
}

// CSRF: a signed token is readable by our own pages only, and must be echoed in a header.
const sign = (value: string) => `${value}.${hmacHex(env.JWT_SECRET, `csrf:${value}`).slice(0, 32)}`;
const validCsrf = (token: unknown): token is string =>
  typeof token === 'string' && token.includes('.') && safeEqual(sign(token.split('.')[0]!), token);

export function issueCsrf(req: Request, res: Response) {
  const current = req.cookies?.[COOKIE.csrf];
  const token = validCsrf(current) ? current : sign(randomToken(18));
  if (token !== current) res.cookie(COOKIE.csrf, token, { ...base, httpOnly: false });
  return token;
}

const allowedOrigins = new Set(
  [env.APP_URL, ...env.CORS_ORIGINS.split(',')].map((o) => o.trim().replace(/\/$/, '')).filter(Boolean),
);
export const originAllowed = (origin: string | undefined) => !origin || allowedOrigins.has(origin);

export function csrfProtection(req: Request, _res: Response, next: NextFunction) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const cookie = req.cookies?.[COOKIE.csrf];
  const header = req.get('x-csrf-token');
  if (!originAllowed(req.get('origin')) || !validCsrf(cookie) || !header || !safeEqual(cookie, header))
    return next(forbidden('Your page is out of date. Refresh and try again.', 'CSRF'));
  next();
}
