import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { createAuthMiddleware } from 'better-auth/api';

import { db } from './db';
import { addDefaultCategories } from './queries';
import * as schema from './schema';

// Vercel fills this in by itself. On a laptop the address comes from BETTER_AUTH_URL in .env.
const onlineHost = process.env.VERCEL_PROJECT_PRODUCTION_URL;

/**
 * Login with email and password, checked against the database. Nobody can sign up.
 *
 * The owner's account comes from LOGIN_EMAIL and LOGIN_PASSWORD, because an empty database has nobody
 * who could add accounts. The owner adds the others in the app, see accounts.ts.
 */
export const auth = betterAuth({
  baseURL: onlineHost ? `https://${onlineHost}` : undefined,
  database: drizzleAdapter(db, { provider: 'pg', schema }),
  emailAndPassword: { enabled: true, disableSignUp: true },
  // Counted in the database, because online the server's memory is not shared or kept.
  rateLimit: { storage: 'database', customRules: { '/sign-in/email': { window: 60, max: 5 } } },
  hooks: {
    // Creates the owner's account at its first login, and follows a changed password.
    before: createAuthMiddleware(async (ctx) => {
      const email = process.env.LOGIN_EMAIL?.toLowerCase();
      const password = process.env.LOGIN_PASSWORD;
      if (ctx.path !== '/sign-in/email' || !email || !password) return;
      if (String(ctx.body?.email).toLowerCase() !== email || ctx.body?.password !== password) return;
      await savePassword(email, password);
    }),
  },
  databaseHooks: {
    user: { create: { after: (user) => addDefaultCategories(user.id) } },
  },
});

/** Sets the password of an account, and creates the account if there is none. Returns its id. */
export async function savePassword(email: string, password: string): Promise<string> {
  const { internalAdapter, password: hasher } = await auth.$context;
  const hash = await hasher.hash(password);
  const found = await internalAdapter.findUserByEmail(email, { includeAccounts: true });
  const user =
    found?.user ??
    (await internalAdapter.createUser(
      { email, name: email.split('@')[0], emailVerified: true },
      { method: 'admin' },
    ));
  if (found?.accounts.length) await internalAdapter.updatePassword(user.id, hash);
  else
    await internalAdapter.linkAccount({
      userId: user.id,
      accountId: user.id,
      providerId: 'credential',
      password: hash,
    });
  return user.id;
}
