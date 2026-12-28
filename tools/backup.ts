// Writes a database backup to backups/. Needs mysqldump (part of MySQL) on the PATH.
import 'dotenv/config';
import { spawnSync } from 'node:child_process';
import { mkdirSync, rmSync, statSync } from 'node:fs';
import { databaseConfig } from '../backend/src/lib/database-url.js';

const url = process.env.DIRECT_DATABASE_URL || process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL is not set.');
  process.exit(1);
}
const db = databaseConfig(url);
mkdirSync('backups', { recursive: true });
const file = `backups/redenim-${new Date().toISOString().replace(/[:.]/g, '-')}.sql`;
const args = [
  `--host=${db.host}`,
  `--port=${db.port}`,
  '--protocol=tcp',
  `--user=${db.user}`,
  ...('ssl' in db ? ['--ssl-mode=REQUIRED'] : []),
  // One consistent snapshot, without stopping the shop.
  '--single-transaction',
  '--no-tablespaces',
  '--set-gtid-purged=OFF',
  '--default-character-set=utf8mb4',
  `--result-file=${file}`,
  db.database,
];
// The password goes through the environment so that it does not show up in the list of running programs.
const r = spawnSync('mysqldump', args, { stdio: 'inherit', env: { ...process.env, MYSQL_PWD: db.password } });
if (r.error || r.status) {
  rmSync(file, { force: true });
  console.error(r.error ? 'mysqldump was not found. Add the MySQL "bin" folder to your PATH.' : 'mysqldump failed.');
  process.exit(1);
}
console.log(
  `Saved ${file} (${Math.round(statSync(file).size / 1024)} KB). It contains customer data: store it encrypted.`,
);
