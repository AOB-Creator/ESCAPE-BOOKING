import { existsSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { drizzle as drizzleNode } from 'drizzle-orm/node-postgres';
import { migrate as migrateNode } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';
import * as schema from './schema';

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

/**
 * `drizzle/` sits next to `src/` and `dist/` (two levels up from source, one
 * from the bundle) or beside the bundle in a Vercel function.
 */
const migrationsFolder = ['../../drizzle', '../drizzle', './drizzle']
  .map((p) => fileURLToPath(new URL(p, import.meta.url)))
  .find((p) => existsSync(p + '/meta/_journal.json'))!;

export interface Database {
  db: Db;
  close(): Promise<void>;
}

/** Connects to Postgres (DATABASE_URL) or an embedded PGlite, then applies migrations. */
export async function openDatabase(opts: { databaseUrl: string; pgliteDir: string }): Promise<Database> {
  if (opts.databaseUrl) {
    // Serverless instances each hold a pool: keep it small.
    const pool = new pg.Pool({ connectionString: opts.databaseUrl, max: process.env.VERCEL ? 3 : 10 });
    const db = drizzleNode(pool, { schema });
    await migrateNode(db, { migrationsFolder });
    return { db: db as unknown as Db, close: () => pool.end() };
  }
  // Loaded only here so production bundles do not need PGlite.
  const { PGlite } = await import('@electric-sql/pglite');
  const { drizzle: drizzlePglite } = await import('drizzle-orm/pglite');
  const { migrate: migratePglite } = await import('drizzle-orm/pglite/migrator');
  if (opts.pgliteDir !== 'memory://') mkdirSync(opts.pgliteDir, { recursive: true });
  const client = new PGlite(opts.pgliteDir);
  const db = drizzlePglite(client, { schema });
  await migratePglite(db, { migrationsFolder });
  return { db: db as unknown as Db, close: () => client.close() };
}
