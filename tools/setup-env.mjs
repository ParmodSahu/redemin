// Creates .env from .env.example with fresh random secrets. Never overwrites an existing file.
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
if (existsSync('.env')) {
  console.log('.env already exists, so nothing was changed.');
  process.exit(0);
}
const secret = () => randomBytes(32).toString('hex');
writeFileSync(
  '.env',
  readFileSync('.env.example', 'utf8')
    .replace(/^JWT_SECRET=.*$/m, `JWT_SECRET=${secret()}`)
    .replace(/^ENCRYPTION_KEY=.*$/m, `ENCRYPTION_KEY=${secret()}`),
  { mode: 0o600 },
);
console.log('Created .env with new secrets. Check DATABASE_URL, then add service keys when you have them.');
