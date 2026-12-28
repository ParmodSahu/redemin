import { createHash } from 'node:crypto';
import type { Request, Response } from 'express';
import QRCode from 'qrcode';
import { env, integrations } from '../config/env.js';
import { prisma } from '../lib/prisma.js';
import { clearAuthCookies, COOKIE, issueCsrf, setAuthCookies, shortCookie } from '../middleware/auth.js';
import { audit } from '../services/audit.service.js';
import * as auth from '../services/auth.service.js';
import { AppError, notFound, unauthorized } from '../utils/errors.js';
import { randomToken, safeEqual } from '../utils/crypto.js';
import * as v from '../validation/auth.schemas.js';

const meta = (req: Request) => ({ userAgent: req.get('user-agent'), ip: req.ip });
const me = (id: string) =>
  prisma.user.findUniqueOrThrow({ where: { id }, include: { role: true } }).then((u) => ({
    id: u.id,
    fullName: u.fullName,
    email: u.email,
    phone: u.phone,
    role: u.role.name,
    hasPassword: Boolean(u.passwordHash),
    twoFactor: u.totpEnabled,
  }));

export const csrf = (req: Request, res: Response) => {
  res.json({ token: issueCsrf(req, res) });
};

export async function register(req: Request, res: Response) {
  await auth.register(v.registerSchema.parse(req.body));
  // Same answer whether or not the address was already registered.
  res.status(201).json({ message: 'Check your email for a link to finish creating your account.' });
}
export async function login(req: Request, res: Response) {
  const input = v.loginSchema.parse(req.body);
  const user = await auth.login(input);
  setAuthCookies(res, await auth.createSession(user.id, input.remember, meta(req)));
  res.json({ user: await me(user.id) });
}
export async function refresh(req: Request, res: Response) {
  const token = req.cookies?.[COOKIE.refresh];
  if (typeof token !== 'string') throw unauthorized();
  try {
    setAuthCookies(res, await auth.refreshSession(token));
  } catch (err) {
    clearAuthCookies(res);
    throw err;
  }
  res.json({ ok: true });
}
export async function logout(req: Request, res: Response) {
  if (req.user) await prisma.session.update({ where: { id: req.user.sessionId }, data: { revokedAt: new Date() } });
  clearAuthCookies(res);
  res.json({ ok: true });
}
export async function session(req: Request, res: Response) {
  res.json({ user: req.user ? await me(req.user.id) : null });
}
export async function verifyEmail(req: Request, res: Response) {
  await auth.verifyEmail(v.tokenSchema.parse(req.body).token);
  res.json({ message: 'Your email is confirmed. You can sign in now.' });
}
export async function forgot(req: Request, res: Response) {
  // Not awaited, so response time does not reveal whether the account exists.
  auth
    .forgotPassword(v.emailSchema.parse(req.body).email)
    .catch((err) => console.error('[auth] reset email failed', err));
  res.json({ message: 'If that address has an account, a reset link is on its way.' });
}
export async function reset(req: Request, res: Response) {
  const { token, password } = v.resetSchema.parse(req.body);
  await auth.resetPassword(token, password);
  clearAuthCookies(res);
  res.json({ message: 'Your password has been changed. Sign in with the new one.' });
}
export async function changePassword(req: Request, res: Response) {
  const body = v.changePasswordSchema.parse(req.body);
  await auth.changePassword(req.user!.id, req.user!.sessionId, body.currentPassword, body.password);
  res.json({ message: 'Password changed. Other devices have been signed out.' });
}
export async function updateProfile(req: Request, res: Response) {
  await prisma.user.update({ where: { id: req.user!.id }, data: v.profileSchema.parse(req.body) });
  res.json({ user: await me(req.user!.id) });
}

export function googleStart(req: Request, res: Response) {
  if (!integrations.google) throw notFound();
  const [state, nonce, verifier] = [randomToken(24), randomToken(24), randomToken(48)];
  const next = typeof req.query.next === 'string' && /^\/(?![/\\])/.test(req.query.next) ? req.query.next : '/account';
  res.cookie(COOKIE.google, JSON.stringify({ state, nonce, verifier, next }), shortCookie);
  res.redirect(auth.googleAuthUrl(state, nonce, createHash('sha256').update(verifier).digest('base64url')));
}
export async function googleCallback(req: Request, res: Response) {
  if (!integrations.google) throw notFound();
  res.clearCookie(COOKIE.google, { ...shortCookie, maxAge: undefined });
  try {
    const saved = JSON.parse(req.cookies?.[COOKIE.google] ?? '{}') as {
      state?: string;
      nonce: string;
      verifier: string;
      next: string;
    };
    if (!saved.state || typeof req.query.code !== 'string' || !safeEqual(saved.state, String(req.query.state)))
      throw unauthorized();
    const user = await auth.googleLogin(req.query.code, saved.verifier, saved.nonce);
    setAuthCookies(res, await auth.createSession(user.id, true, meta(req)));
    res.redirect(env.APP_URL + saved.next);
  } catch (err) {
    const code = err instanceof AppError ? err.code : 'GOOGLE_FAILED';
    res.redirect(`${env.APP_URL}/login?error=${code}`);
  }
}

export async function totpBegin(req: Request, res: Response) {
  const { secret, uri } = await auth.beginTotp(req.user!.id);
  res.json({ secret, qr: await QRCode.toDataURL(uri, { margin: 1, width: 220 }) });
}
export async function totpEnable(req: Request, res: Response) {
  await auth.setTotp(req.user!.id, v.codeSchema.parse(req.body).code, true);
  await audit(req, 'two_factor.enabled', 'User', req.user!.id);
  res.json({ ok: true });
}
export async function totpDisable(req: Request, res: Response) {
  await auth.setTotp(req.user!.id, v.codeSchema.parse(req.body).code, false);
  await audit(req, 'two_factor.disabled', 'User', req.user!.id);
  res.json({ ok: true });
}
