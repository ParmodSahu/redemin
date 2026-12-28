import { prisma } from '../lib/prisma.js';
import { retryFailedEmails } from './email.service.js';
import { expireUnpaidOrders } from './payment.service.js';

/** Background work. Every task locks what it touches, so running several API instances is safe. */
export function startJobs() {
  let busy = false;
  const tick = async () => {
    if (busy) return;
    busy = true;
    try {
      await expireUnpaidOrders();
      await retryFailedEmails();
      const old = new Date(Date.now() - 7 * 86400_000);
      await prisma.session.deleteMany({ where: { OR: [{ expiresAt: { lt: old } }, { revokedAt: { lt: old } }] } });
      await prisma.passwordResetToken.deleteMany({ where: { expiresAt: { lt: old } } });
      await prisma.emailVerificationToken.deleteMany({ where: { expiresAt: { lt: old } } });
    } catch (err) {
      console.error('[jobs]', err);
    } finally {
      busy = false;
    }
  };
  const timer = setInterval(tick, 60_000);
  timer.unref();
  void tick();
  return () => clearInterval(timer);
}
