import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import nodemailer from 'nodemailer';
import { env, integrations, isProd } from '../config/env.js';

const transport = integrations.smtp
  ? nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_PORT === 465,
      auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
    })
  : null;

export const outboxDir = path.resolve(process.cwd(), process.cwd().endsWith('backend') ? '.outbox' : 'backend/.outbox');

/** Sends an email. Without SMTP settings, development builds write it to backend/.outbox instead. */
export async function sendMail(to: string, subject: string, html: string, text: string) {
  if (transport) {
    await transport.sendMail({ from: env.MAIL_FROM, to, subject, html, text });
    return;
  }
  if (isProd) throw new Error('SMTP is not configured');
  await mkdir(outboxDir, { recursive: true });
  const name = `${Date.now()}-${subject.replace(/[^a-z0-9]+/gi, '-').slice(0, 50)}-${to.replace(/[^a-z0-9]+/gi, '_')}.html`;
  await writeFile(path.join(outboxDir, name), `<!-- to: ${to} | subject: ${subject} -->\n${html}`);
  if (env.NODE_ENV !== 'test') console.log(`[mail] "${subject}" to ${to} saved to backend/.outbox/${name}`);
}
