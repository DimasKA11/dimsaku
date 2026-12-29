import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { createAuthMiddleware } from 'better-auth/api';

import { db } from './db';
import { addDefaultCategories } from './queries';
import * as schema from './schema';

// Vercel fills this in by itself. On a laptop the address comes from BETTER_AUTH_URL in .env.
const onlineHost = process.env.VERCEL_PROJECT_PRODUCTION_URL;

/**
 * Login with email and password. Nobody can sign up.
 *
 * shortcut: there is one account, set in .env, until an admin panel can create accounts.
 */
export const auth = betterAuth({
  baseURL: onlineHost ? `https://${onlineHost}` : undefined,
  database: drizzleAdapter(db, { provider: 'pg', schema }),
  emailAndPassword: { enabled: true, disableSignUp: true },
  // Counted in the database, because online the server's memory is not shared or kept.
  rateLimit: { storage: 'database', customRules: { '/sign-in/email': { window: 60, max: 5 } } },
  hooks: {
    // Creates the account from .env at its first login, and follows a changed password.
    before: createAuthMiddleware(async (ctx) => {
      const email = process.env.LOGIN_EMAIL?.toLowerCase();
      const password = process.env.LOGIN_PASSWORD;
      if (ctx.path !== '/sign-in/email' || !email || !password) return;
      if (String(ctx.body?.email).toLowerCase() !== email || ctx.body?.password !== password) return;

      const { internalAdapter, password: hasher } = ctx.context;
      const hash = await hasher.hash(password);
      const existing = await internalAdapter.findUserByEmail(email);
      if (existing) return internalAdapter.updatePassword(existing.user.id, hash);
      const user = await internalAdapter.createUser(
        { email, name: email.split('@')[0], emailVerified: true },
        { method: 'admin' },
      );
      await internalAdapter.linkAccount({
        userId: user.id,
        accountId: user.id,
        providerId: 'credential',
        password: hash,
      });
    }),
  },
  databaseHooks: {
    user: { create: { after: (user) => addDefaultCategories(user.id) } },
  },
});
