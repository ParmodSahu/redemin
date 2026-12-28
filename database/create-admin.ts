import { createInterface } from 'node:readline/promises';
import { prisma } from '../backend/src/lib/prisma.js';
import { hashPassword } from '../backend/src/services/auth.service.js';
import { password as passwordRule } from '../backend/src/validation/auth.schemas.js';
import { email as emailRule } from '../backend/src/validation/common.js';

/**
 * Creates an administrator, or promotes an existing account. Run: npm run admin:create
 * The password is typed at the prompt (hidden), so it never lands in shell history or source code.
 * For automated setups, ADMIN_EMAIL, ADMIN_NAME and ADMIN_PASSWORD may be passed as environment variables.
 */
function hidden(question: string): Promise<string> {
  return new Promise((resolve) => {
    process.stdout.write(question);
    const { stdin } = process;
    let value = '';
    stdin.setRawMode?.(true);
    stdin.resume();
    stdin.setEncoding('utf8');
    const onData = (chunk: string) => {
      for (const ch of chunk) {
        if (ch === '\u0003') process.exit(130);
        if (ch === '\r' || ch === '\n') {
          stdin.setRawMode?.(false);
          stdin.pause();
          stdin.off('data', onData);
          process.stdout.write('\n');
          return resolve(value);
        }
        value = ch === '\u007f' || ch === '\b' ? value.slice(0, -1) : value + ch;
      }
    };
    stdin.on('data', onData);
  });
}

let { ADMIN_EMAIL: email = '', ADMIN_NAME: name = '', ADMIN_PASSWORD: password = '' } = process.env;
if (!email || !password) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  email ||= await rl.question('Email: ');
  name ||= await rl.question('Full name: ');
  rl.close();
  password = await hidden('Password (at least 10 characters): ');
  if ((await hidden('Repeat password: ')) !== password) {
    console.error('The passwords do not match.');
    process.exit(1);
  }
}
const e = emailRule.safeParse(email);
const p = passwordRule.safeParse(password);
if (!e.success || !p.success) {
  console.error((e.error ?? p.error)!.issues[0]!.message);
  process.exit(1);
}
const role = await prisma.role.upsert({ where: { name: 'ADMIN' }, create: { name: 'ADMIN' }, update: {} });
const data = {
  passwordHash: await hashPassword(p.data),
  roleId: role.id,
  emailVerifiedAt: new Date(),
  isActive: true,
  failedLogins: 0,
  lockedUntil: null,
};
const user = await prisma.user.upsert({
  where: { email: e.data },
  create: { ...data, email: e.data, fullName: name.trim() || 'Administrator' },
  update: data,
});
await prisma.session.updateMany({ where: { userId: user.id }, data: { revokedAt: new Date() } });
await prisma.auditLog.create({ data: { userId: user.id, action: 'admin.created', entity: 'User', entityId: user.id } });
console.log(
  `Administrator ready: ${user.email}. Sign in at /admin, then turn on two-factor authentication under Security.`,
);
await prisma.$disconnect();
