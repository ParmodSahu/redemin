import argon2 from 'argon2';
import { createRemoteJWKSet, jwtVerify, SignJWT } from 'jose';
import type { User } from '../generated/prisma/client.js';
import { env } from '../config/env.js';
import { prisma, transaction, isUniqueViolation, type Tx } from '../lib/prisma.js';
import { decrypt, encrypt, randomToken, sha256 } from '../utils/crypto.js';
import { AppError, badRequest, forbidden, unauthorized } from '../utils/errors.js';
import { newTotpSecret, verifyTotp } from '../utils/totp.js';
import { accountEmails } from './email.service.js';

const jwtKey = new TextEncoder().encode(env.JWT_SECRET);
export const ACCESS_SECONDS = 15 * 60;
const DAY = 86400_000;
const MAX_FAILURES = 5;
const LOCK_MINUTES = 15;

export const hashPassword = (password: string) =>
  argon2.hash(password, { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 });
// Checked when the email is unknown, so response time does not reveal which addresses have accounts.
const dummyHash = hashPassword(randomToken());

const roleId = async (db: Tx, name: 'CUSTOMER' | 'ADMIN') =>
  (await db.role.upsert({ where: { name }, create: { name }, update: {} })).id;

export async function register(input: { fullName: string; email: string; phone: string; password: string }) {
  const passwordHash = await hashPassword(input.password);
  const existing = await prisma.user.findUnique({ where: { email: input.email } });
  if (existing) {
    if (existing.emailVerifiedAt) await accountEmails.alreadyRegistered(input.email);
    else await sendVerification(existing);
    return;
  }
  try {
    const user = await prisma.user.create({
      data: {
        fullName: input.fullName,
        email: input.email,
        phone: input.phone,
        passwordHash,
        termsAcceptedAt: new Date(),
        roleId: await roleId(prisma, 'CUSTOMER'),
      },
    });
    await sendVerification(user);
  } catch (err) {
    if (!isUniqueViolation(err)) throw err;
  }
}

export async function sendVerification(user: User) {
  const token = randomToken();
  await prisma.emailVerificationToken.create({
    data: { userId: user.id, tokenHash: sha256(token), expiresAt: new Date(Date.now() + DAY) },
  });
  await accountEmails.verify(user.email, user.fullName, token);
}

/** Once an email is proven, guest orders placed with it join the account. */
const adoptGuestOrders = (tx: Tx, user: { id: string; email: string }) =>
  tx.order.updateMany({ where: { userId: null, email: user.email }, data: { userId: user.id } });

export async function verifyEmail(token: string) {
  const user = await transaction(async (tx) => {
    const { count } = await tx.emailVerificationToken.updateMany({
      where: { tokenHash: sha256(token), usedAt: null, expiresAt: { gt: new Date() } },
      data: { usedAt: new Date() },
    });
    if (!count)
      throw badRequest('This link has expired or was already used. Sign in to get a new one.', 'INVALID_TOKEN');
    const row = await tx.emailVerificationToken.findUniqueOrThrow({ where: { tokenHash: sha256(token) } });
    const user = await tx.user.update({ where: { id: row.userId }, data: { emailVerifiedAt: new Date() } });
    await adoptGuestOrders(tx, user);
    return user;
  });
  void accountEmails.registered(user.email, user.fullName);
}

export async function login(input: { email: string; password: string; totp?: string; admin?: boolean }) {
  const wrong = () => unauthorized('The email or password is incorrect.', 'INVALID_CREDENTIALS');
  const user = await prisma.user.findUnique({ where: { email: input.email }, include: { role: true } });
  const locked = !!user?.lockedUntil && user.lockedUntil > new Date();
  const ok = await argon2.verify(user?.passwordHash ?? (await dummyHash), input.password);
  if (locked)
    throw new AppError(
      429,
      'ACCOUNT_LOCKED',
      `Too many attempts. Try again in ${LOCK_MINUTES} minutes or reset your password.`,
    );
  if (!user) throw wrong();
  const fail = async () => {
    const { failedLogins } = await prisma.user.update({
      where: { id: user.id },
      data: { failedLogins: { increment: 1 } },
    });
    if (failedLogins >= MAX_FAILURES)
      await prisma.user.update({
        where: { id: user.id },
        data: { failedLogins: 0, lockedUntil: new Date(Date.now() + LOCK_MINUTES * 60_000) },
      });
  };
  if (!ok || !user.passwordHash) {
    await fail();
    throw wrong();
  }
  if (input.admin && user.role.name !== 'ADMIN') {
    await fail();
    throw wrong();
  }
  if (!user.isActive) throw forbidden('This account has been deactivated. Contact us for help.', 'ACCOUNT_INACTIVE');
  if (!user.emailVerifiedAt) {
    await sendVerification(user);
    throw forbidden('Confirm your email first. We have sent you a new link.', 'EMAIL_NOT_VERIFIED');
  }
  if (user.totpEnabled) {
    if (!input.totp) throw unauthorized('Enter the 6-digit code from your authenticator app.', 'TOTP_REQUIRED');
    const step = verifyTotp(decrypt(user.totpSecret!), input.totp, user.totpLastStep);
    if (step === null) {
      await fail();
      throw unauthorized('That code is not correct.', 'TOTP_INVALID');
    }
    await prisma.user.update({ where: { id: user.id }, data: { totpLastStep: step } });
  }
  await prisma.user.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: null } });
  return user;
}

export const signAccess = (userId: string, sessionId: string) =>
  new SignJWT({ sid: sessionId })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(userId)
    .setIssuer('redenim')
    .setAudience('redenim-web')
    .setIssuedAt()
    .setExpirationTime(`${ACCESS_SECONDS}s`)
    .sign(jwtKey);

export async function verifyAccess(token: string) {
  const { payload } = await jwtVerify(token, jwtKey, {
    issuer: 'redenim',
    audience: 'redenim-web',
    algorithms: ['HS256'],
  });
  const session = await prisma.session.findUnique({
    where: { id: String(payload.sid) },
    include: { user: { include: { role: true } } },
  });
  if (
    !session ||
    session.userId !== payload.sub ||
    session.revokedAt ||
    session.expiresAt < new Date() ||
    !session.user.isActive
  )
    return null;
  return session;
}

export async function createSession(userId: string, remember: boolean, meta: { userAgent?: string; ip?: string }) {
  const refresh = randomToken();
  const days = remember ? 30 : 1;
  const session = await prisma.session.create({
    data: {
      userId,
      remember,
      tokenHash: sha256(refresh),
      userAgent: meta.userAgent?.slice(0, 300),
      ip: meta.ip,
      expiresAt: new Date(Date.now() + days * DAY),
    },
  });
  return { access: await signAccess(userId, session.id), refresh, remember, expiresAt: session.expiresAt };
}

/**
 * Swaps a refresh token for a new pair. If an already-replaced token turns up again later, someone
 * has a stolen copy, so the whole session is ended. A short grace period covers parallel tabs.
 */
export async function refreshSession(token: string) {
  const hash = sha256(token);
  const next = randomToken();
  const { count } = await prisma.session.updateMany({
    where: { tokenHash: hash, revokedAt: null, expiresAt: { gt: new Date() }, user: { isActive: true } },
    data: { previousHash: hash, tokenHash: sha256(next), rotatedAt: new Date() },
  });
  if (count) {
    const s = await prisma.session.findUniqueOrThrow({ where: { tokenHash: sha256(next) } });
    return { access: await signAccess(s.userId, s.id), refresh: next, remember: s.remember, expiresAt: s.expiresAt };
  }
  const old = await prisma.session.findUnique({ where: { previousHash: hash } });
  if (old && !old.revokedAt && old.expiresAt > new Date()) {
    if (old.rotatedAt && Date.now() - old.rotatedAt.getTime() < 30_000)
      return {
        access: await signAccess(old.userId, old.id),
        refresh: null,
        remember: old.remember,
        expiresAt: old.expiresAt,
      };
    await prisma.session.update({ where: { id: old.id }, data: { revokedAt: new Date() } });
  }
  throw unauthorized('Your session has ended. Please sign in again.', 'SESSION_ENDED');
}

export const revokeSessions = (userId: string, exceptSessionId?: string, db: Tx = prisma) =>
  db.session.updateMany({
    where: { userId, revokedAt: null, ...(exceptSessionId && { id: { not: exceptSessionId } }) },
    data: { revokedAt: new Date() },
  });

export async function forgotPassword(email: string) {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !user.isActive) return;
  const token = randomToken();
  await prisma.passwordResetToken.updateMany({
    where: { userId: user.id, usedAt: null },
    data: { usedAt: new Date() },
  });
  await prisma.passwordResetToken.create({
    data: { userId: user.id, tokenHash: sha256(token), expiresAt: new Date(Date.now() + 30 * 60_000) },
  });
  await accountEmails.reset(user.email, token);
}

export async function resetPassword(token: string, password: string) {
  const passwordHash = await hashPassword(password);
  const user = await transaction(async (tx) => {
    const { count } = await tx.passwordResetToken.updateMany({
      where: { tokenHash: sha256(token), usedAt: null, expiresAt: { gt: new Date() } },
      data: { usedAt: new Date() },
    });
    if (!count) throw badRequest('This link has expired or was already used. Request a new one.', 'INVALID_TOKEN');
    const row = await tx.passwordResetToken.findUniqueOrThrow({
      where: { tokenHash: sha256(token) },
      include: { user: true },
    });
    // Opening the link proves the address, so it also counts as verification.
    const user = await tx.user.update({
      where: { id: row.userId },
      data: {
        passwordHash,
        failedLogins: 0,
        lockedUntil: null,
        emailVerifiedAt: row.user.emailVerifiedAt ?? new Date(),
      },
    });
    await revokeSessions(user.id, undefined, tx);
    await adoptGuestOrders(tx, user);
    return user;
  });
  void accountEmails.passwordChanged(user.email);
}

export async function changePassword(userId: string, sessionId: string, current: string | undefined, next: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  if (user.passwordHash && !(await argon2.verify(user.passwordHash, current ?? '')))
    throw badRequest('Your current password is incorrect.', 'WRONG_PASSWORD');
  await prisma.user.update({ where: { id: userId }, data: { passwordHash: await hashPassword(next) } });
  await revokeSessions(userId, sessionId);
  void accountEmails.passwordChanged(user.email);
}

// ---------------------------------------------------------------- Google sign-in

const googleKeys = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));
const redirectUri = () => `${env.APP_URL}/api/auth/google/callback`;

export function googleAuthUrl(state: string, nonce: string, challenge: string) {
  return (
    'https://accounts.google.com/o/oauth2/v2/auth?' +
    new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID!,
      redirect_uri: redirectUri(),
      response_type: 'code',
      scope: 'openid email profile',
      state,
      nonce,
      code_challenge: challenge,
      code_challenge_method: 'S256',
      prompt: 'select_account',
    })
  );
}

export async function googleLogin(code: string, verifier: string, nonce: string) {
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    signal: AbortSignal.timeout(10000),
    body: new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID!,
      client_secret: env.GOOGLE_CLIENT_SECRET!,
      code,
      code_verifier: verifier,
      grant_type: 'authorization_code',
      redirect_uri: redirectUri(),
    }),
  });
  const { id_token } = (await res.json()) as { id_token?: string };
  if (!id_token) throw unauthorized('Google sign-in did not complete.', 'GOOGLE_FAILED');
  const { payload } = await jwtVerify(id_token, googleKeys, {
    issuer: ['https://accounts.google.com', 'accounts.google.com'],
    audience: env.GOOGLE_CLIENT_ID,
  });
  if (payload.nonce !== nonce || !payload.email_verified || typeof payload.email !== 'string')
    throw unauthorized('Google sign-in did not complete.', 'GOOGLE_FAILED');
  return googleUser(payload.sub!, payload.email.toLowerCase(), String(payload.name ?? payload.email.split('@')[0]));
}

export async function googleUser(googleId: string, email: string, name: string) {
  return transaction(async (tx) => {
    const found =
      (await tx.user.findUnique({ where: { googleId }, include: { role: true } })) ??
      (await tx.user.findUnique({ where: { email }, include: { role: true } }));
    // Administrators must use a password and, if enabled, their second factor.
    if (found?.role.name === 'ADMIN')
      throw forbidden('Administrators must sign in with a password.', 'ADMIN_PASSWORD_REQUIRED');
    if (found && !found.isActive)
      throw forbidden('This account has been deactivated. Contact us for help.', 'ACCOUNT_INACTIVE');
    if (!found) {
      const user = await tx.user.create({
        data: {
          googleId,
          email,
          fullName: name,
          emailVerifiedAt: new Date(),
          termsAcceptedAt: new Date(),
          roleId: await roleId(tx, 'CUSTOMER'),
        },
      });
      await adoptGuestOrders(tx, user);
      return user;
    }
    if (found.googleId === googleId) return found;
    if (!found.emailVerifiedAt) {
      // Whoever registered this address never proved they own it. Drop their password before linking.
      await revokeSessions(found.id, undefined, tx);
      await adoptGuestOrders(tx, found);
      return tx.user.update({
        where: { id: found.id },
        data: { googleId, passwordHash: null, emailVerifiedAt: new Date() },
      });
    }
    return tx.user.update({ where: { id: found.id }, data: { googleId } });
  });
}

// ---------------------------------------------------------------- Two-factor authentication

export async function beginTotp(userId: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  if (user.totpEnabled) throw badRequest('Two-factor authentication is already on.');
  const secret = newTotpSecret();
  await prisma.user.update({ where: { id: userId }, data: { totpSecret: encrypt(secret), totpLastStep: null } });
  return { secret, uri: `otpauth://totp/ReDenim:${encodeURIComponent(user.email)}?secret=${secret}&issuer=ReDenim` };
}

export async function setTotp(userId: string, code: string, enable: boolean) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  if (!user.totpSecret) throw badRequest('Start setup first.');
  const step = verifyTotp(decrypt(user.totpSecret), code, user.totpLastStep);
  if (step === null) throw badRequest('That code is not correct.', 'TOTP_INVALID');
  await prisma.user.update({
    where: { id: userId },
    data: enable
      ? { totpEnabled: true, totpLastStep: step }
      : { totpEnabled: false, totpSecret: null, totpLastStep: null },
  });
}
