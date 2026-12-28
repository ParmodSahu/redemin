import { PrismaMariaDb } from '@prisma/adapter-mariadb';
import { env } from '../config/env.js';
import { Prisma, PrismaClient } from '../generated/prisma/client.js';
import { databaseConfig } from './database-url.js';

export const prisma = new PrismaClient({
  // Prisma's MariaDB adapter is also its official MySQL adapter.
  adapter: new PrismaMariaDb({ ...databaseConfig(env.DATABASE_URL), connectionLimit: 10 }),
  transactionOptions: {
    maxWait: 15000,
    timeout: 20000,
    // MySQL's default (repeatable read) keeps showing data from when the transaction began, even after it has
    // waited for someone else's lock. Stock, payment and coupon checks must see what that person just changed.
    isolationLevel: 'ReadCommitted',
  },
});
export type Tx = Prisma.TransactionClient;
export { Prisma };

export const isUniqueViolation = (err: unknown) => (err as { code?: string })?.code === 'P2002';
const isDeadlock = (err: unknown) => {
  const { code, message = '' } = (err ?? {}) as { code?: string; message?: string };
  return code === 'P2034' || (code === 'P2010' && /1213|deadlock/i.test(message));
};
const pause = (attempt: number) => new Promise((r) => setTimeout(r, attempt * 20 + Math.random() * 40));

/** Runs a transaction again if MySQL ended it to break a deadlock. Nothing from the failed attempt is kept. */
export async function transaction<T>(work: (tx: Tx) => Promise<T>, attempts = 6): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await prisma.$transaction(work);
    } catch (err) {
      if (i >= attempts || !isDeadlock(err)) throw err;
      await pause(i);
    }
  }
}

/** Two requests can both try to create the same row in an upsert. The second attempt finds it and updates it. */
export async function upserting<T>(work: () => Promise<T>, attempts = 4): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await work();
    } catch (err) {
      if (i >= attempts || !(isUniqueViolation(err) || isDeadlock(err))) throw err;
      await pause(i);
    }
  }
}
