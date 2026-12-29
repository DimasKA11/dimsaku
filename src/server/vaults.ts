import { and, asc, eq, getTableColumns, sql } from 'drizzle-orm';

import type { Records } from '@/lib/records';

import { db } from './db';
import { categories, recurring, transactions, vault } from './schema';

/**
 * Stores the locked records of each account. The server cannot read them, see src/lib/vault.ts.
 * The first argument is always the id of the account, and every query filters on it.
 */

const newVersion = sql`gen_random_uuid()`;

/** The vault, or null when there is none. Without the data if `known` is still the newest version. */
export async function getVault(userId: string, known?: string) {
  const { userId: _, ...columns } = getTableColumns(vault);
  const [found] = await db.select(columns).from(vault).where(eq(vault.userId, userId));
  if (!found) return null;
  return { ...found, data: found.version === known ? null : found.data };
}

/** Saves new data and returns its version, or null when another device saved first. */
export async function saveVault(userId: string, version: string, data: string) {
  const [saved] = await db
    .update(vault)
    .set({ data, version: newVersion })
    .where(and(eq(vault.userId, userId), eq(vault.version, version)))
    .returning({ version: vault.version });
  return saved?.version ?? null;
}

/** Replaces the locked keys, after a new passphrase. Returns false when another device saved first. */
export async function saveKeys(userId: string, version: string, keys: string) {
  const saved = await db
    .update(vault)
    .set({ keys })
    .where(and(eq(vault.userId, userId), eq(vault.version, version)))
    .returning({ version: vault.version });
  return saved.length > 0;
}

/**
 * Stores the first vault of an account and deletes its readable records, both or neither.
 * Returns its version, or null when the account already has a vault.
 */
export async function createVault(userId: string, keys: string, data: string) {
  return db.transaction(async (tx) => {
    const [added] = await tx
      .insert(vault)
      .values({ userId, keys, data })
      .onConflictDoNothing()
      .returning({ version: vault.version });
    if (!added) return null;
    for (const table of [recurring, transactions, categories])
      await tx.delete(table).where(eq(table.userId, userId));
    return added.version;
  });
}

/** The readable records from before the vault, or null when there are none. */
export async function getOldRecords(userId: string): Promise<Records | null> {
  const rows = async <T extends typeof categories | typeof transactions | typeof recurring>(table: T) => {
    const found = await db
      .select()
      .from(table as typeof categories)
      .where(eq(table.userId, userId))
      .orderBy(asc(table.id));
    return found.map(({ userId: _, ...row }) => row) as unknown as Omit<T['$inferSelect'], 'userId'>[];
  };
  const old = {
    categories: await rows(categories),
    transactions: await rows(transactions),
    recurring: await rows(recurring),
  };
  return old.categories.length ? old : null;
}
