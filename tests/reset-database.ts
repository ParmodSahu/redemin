import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { createConnection } from 'mariadb';
import { databaseConfig } from '../backend/src/lib/database-url.js';

/** Empties the test database and rebuilds it from the real migration files. */
export async function rebuildDatabase(url: string) {
  const config = databaseConfig(url);
  if (!/test/.test(config.database)) throw new Error('The test database must have "test" in its name.');
  const db = await createConnection({ ...config, multipleStatements: true });
  const tables: { name: string }[] = await db.query(
    'SELECT table_name AS name FROM information_schema.tables WHERE table_schema = DATABASE()',
  );
  if (tables.length)
    await db.query(
      `SET FOREIGN_KEY_CHECKS = 0; DROP TABLE ${tables.map((t) => `\`${t.name}\``).join(', ')}; SET FOREIGN_KEY_CHECKS = 1`,
    );
  const dir = path.resolve('database/migrations');
  for (const name of readdirSync(dir)
    .filter((d) => /^\d/.test(d))
    .sort())
    await db.query(readFileSync(path.join(dir, name, 'migration.sql'), 'utf8'));
  await db.end();
}
