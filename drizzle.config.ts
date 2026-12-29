import { defineConfig } from 'drizzle-kit';

// Neon's address with -pooler is for the app. Migrations need the direct one, which is the same without it.
const url = process.env.DATABASE_URL?.replace('-pooler.', '.');

// Without this check the build would quietly prepare a local database and leave Neon empty.
if (process.env.VERCEL && !url) throw new Error('DATABASE_URL is not set in Vercel');

/** Uses the online database when DATABASE_URL is set, otherwise the one on this laptop. */
export default defineConfig({
  dialect: 'postgresql',
  schema: './src/server/schema.ts',
  out: './src/server/migrations',
  ...(url ? { dbCredentials: { url } } : { driver: 'pglite', dbCredentials: { url: './.pglite' } }),
});
