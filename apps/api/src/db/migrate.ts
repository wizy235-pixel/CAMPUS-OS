import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool } from './pool.js';

const migrationDirectory = fileURLToPath(new URL('../../../../database/migrations/', import.meta.url));
const migrationPattern = /^\d{3}_[a-z0-9_]+\.sql$/;
const migrationLock = [874203, 1] as const;

async function migrate() {
  const client = await pool.connect();
  let lockAcquired = false;

  try {
    await client.query('SELECT pg_advisory_lock($1, $2)', [...migrationLock]);
    lockAcquired = true;
    await client.query(`
      CREATE TABLE IF NOT EXISTS campusos_schema_migrations (
        version TEXT PRIMARY KEY,
        checksum CHAR(64) NOT NULL,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    const files = (await readdir(migrationDirectory)).filter((file) => file.endsWith('.sql')).sort();
    const invalidFile = files.find((file) => !migrationPattern.test(file));
    if (invalidFile) {
      throw new Error(`Invalid database migration filename: ${invalidFile}`);
    }

    const { rows } = await client.query<{ version: string; checksum: string }>(
      'SELECT version, checksum FROM campusos_schema_migrations',
    );
    const applied = new Map(rows.map((row) => [row.version, row.checksum]));
    if (applied.size === 0) {
      const { rows: schemaRows } = await client.query<{ hasExistingSchema: boolean }>(`
        SELECT EXISTS (
          SELECT 1 FROM information_schema.tables
          WHERE table_schema = 'public'
            AND table_type = 'BASE TABLE'
            AND table_name <> 'campusos_schema_migrations'
        ) AS "hasExistingSchema"
      `);
      if (schemaRows[0]?.hasExistingSchema) {
        throw new Error('Database already contains tables without CampusOS migration history; refusing to reapply migrations');
      }
    }

    for (const file of files) {
      const source = await readFile(resolve(migrationDirectory, file), 'utf8');
      const checksum = createHash('sha256').update(source).digest('hex');
      const existingChecksum = applied.get(file);
      if (existingChecksum) {
        if (existingChecksum.trim() !== checksum) {
          throw new Error(`Applied database migration was modified: ${file}`);
        }
        continue;
      }

      await client.query('BEGIN');
      try {
        await client.query(stripTransactionWrapper(source));
        await client.query(
          'INSERT INTO campusos_schema_migrations (version, checksum) VALUES ($1, $2)',
          [file, checksum],
        );
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK');
        throw new Error(`Failed to apply database migration ${file}`, { cause: error });
      }
      console.info(`Applied database migration ${file}`);
    }
  } finally {
    if (lockAcquired) {
      try {
        await client.query('SELECT pg_advisory_unlock($1, $2)', [...migrationLock]);
      } catch (error) {
        console.error('Could not release the database migration lock', error);
      }
    }
    client.release();
    await pool.end();
  }
}

function stripTransactionWrapper(source: string) {
  return source
    .replace(/^\s*BEGIN\s*;\s*/i, '')
    .replace(/\s*COMMIT\s*;\s*$/i, '');
}

void migrate().catch((error: unknown) => {
  console.error('Database migration failed', error);
  process.exitCode = 1;
});
