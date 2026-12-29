import { createRequire } from 'node:module';

import { drizzle } from 'drizzle-orm/node-postgres';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';

type Database = PgDatabase<PgQueryResultHKT>;

/** Picks the database: Neon online, PGlite (a small Postgres in a folder) on a laptop. */
function connect(): Database {
  if (process.env.DATABASE_URL) {
    const online = drizzle(process.env.DATABASE_URL);
    // Neon closes connections that are not used. Without a listener that would stop the whole server.
    online.$client.on('error', (error: Error) => console.error('Database connection lost:', error.message));
    return online;
  }
  // Without this check, a forgotten setting online would save data to a disk that gets wiped.
  if (process.env.NODE_ENV === 'production') throw new Error('DATABASE_URL is not set');
  // Loaded this way because PGlite cannot find its own files once Metro bundles it.
  const load = createRequire(`${process.cwd()}/package.json`);
  const pglite: typeof import('drizzle-orm/pglite') = load('drizzle-orm/pglite');
  return pglite.drizzle(process.env.NODE_ENV === 'test' ? 'memory://' : './.pglite');
}

// The dev server reloads this file on every edit, so the connection is kept and reused.
const kept = globalThis as { db?: Database };

export const db = (kept.db ??= connect());
