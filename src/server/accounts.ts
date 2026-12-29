import { asc, eq } from 'drizzle-orm';

import type { AccountInput } from '@/lib/rules';

import { auth, savePassword } from './auth';
import { db } from './db';
import { user } from './schema';

/** The owner is the account in LOGIN_EMAIL. Only the owner can see and add accounts. */
export const isOwnerEmail = (email: string) => email.toLowerCase() === process.env.LOGIN_EMAIL?.toLowerCase();

export async function isOwner(userId: string) {
  const [found] = await db.select({ email: user.email }).from(user).where(eq(user.id, userId));
  return !!found && isOwnerEmail(found.email);
}

export function listAccounts() {
  return db.select({ id: user.id, email: user.email }).from(user).orderBy(asc(user.createdAt));
}

/** Adds an account, or gives an existing one a new password and signs it out everywhere. */
export async function saveAccount({ email, password }: AccountInput) {
  const id = await savePassword(email, password);
  const { internalAdapter } = await auth.$context;
  await internalAdapter.deleteUserSessions(id);
}
