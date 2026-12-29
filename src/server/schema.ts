import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  foreignKey,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';

/**
 * The tables in the online database (Postgres, at Neon).
 * After changing this file, run `npm run db:generate`, read the new SQL file in migrations/,
 * then run `npm run db:migrate`.
 */

// ---------- Accounts ----------
// Better Auth reads and writes these five. Their names and columns are fixed by it.

const createdAt = timestamp({ withTimezone: true }).notNull().defaultNow();
const updatedAt = timestamp({ withTimezone: true }).notNull().defaultNow();

export const user = pgTable('user', {
  id: text().primaryKey(),
  name: text().notNull(),
  email: text().notNull().unique(),
  emailVerified: boolean().notNull().default(false),
  image: text(),
  createdAt,
  updatedAt,
});

/** The owner of a row. Deleting the account deletes everything it owns. */
const userId = () =>
  text()
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' });

export const session = pgTable(
  'session',
  {
    id: text().primaryKey(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    token: text().notNull().unique(),
    createdAt,
    updatedAt,
    ipAddress: text(),
    userAgent: text(),
    userId: userId(),
  },
  (t) => [index('session_user').on(t.userId)],
);

export const account = pgTable(
  'account',
  {
    id: text().primaryKey(),
    accountId: text().notNull(),
    providerId: text().notNull(),
    userId: userId(),
    accessToken: text(),
    refreshToken: text(),
    idToken: text(),
    accessTokenExpiresAt: timestamp({ withTimezone: true }),
    refreshTokenExpiresAt: timestamp({ withTimezone: true }),
    scope: text(),
    password: text(),
    createdAt,
    updatedAt,
  },
  (t) => [index('account_user').on(t.userId)],
);

export const verification = pgTable(
  'verification',
  {
    id: text().primaryKey(),
    identifier: text().notNull(),
    value: text().notNull(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    createdAt,
    updatedAt,
  },
  (t) => [index('verification_identifier').on(t.identifier)],
);

/** Counts login attempts, to slow down guessing. */
export const rateLimit = pgTable('rateLimit', {
  id: text().primaryKey(),
  key: text().notNull().unique(),
  count: integer().notNull(),
  lastRequest: bigint({ mode: 'number' }).notNull(),
});

// ---------- Money ----------

/**
 * All money data of one account, locked on the user's device before it gets here.
 * Nobody with access to this database can read it. See src/lib/vault.ts.
 */
export const vault = pgTable('vault', {
  userId: text()
    .primaryKey()
    .references(() => user.id, { onDelete: 'cascade' }),
  // New after every save, so a device with older records cannot overwrite newer ones.
  version: uuid().notNull().defaultRandom(),
  // The key to the data, locked with the passphrase and with the recovery code.
  keys: text().notNull(),
  data: text().notNull(),
});

// The three tables below are from before the vault and are readable. An account's rows are deleted when
// it makes its vault. Remove the tables, and getOldRecords, once no account has rows here anymore.
//
// Every row has an owner. A transaction points to its category by owner and id together,
// so the database itself refuses a category that belongs to someone else.

const id = integer().primaryKey().generatedAlwaysAsIdentity();
/** Whole rupiah. A plain integer stops at 2 billion. */
const rupiah = () => bigint({ mode: 'number' });

/** What money is spent on or comes from. */
export const categories = pgTable(
  'categories',
  {
    id,
    userId: userId(),
    name: text().notNull(),
    type: text({ enum: ['income', 'expense'] }).notNull(),
    // Monthly limit, the same every month. Null means no budget.
    budget: rupiah(),
  },
  (t) => [
    unique('categories_name').on(t.userId, t.type, t.name),
    unique('categories_owner').on(t.userId, t.id),
  ],
);

/** Money in and out. */
export const transactions = pgTable(
  'transactions',
  {
    id,
    userId: userId(),
    // Always positive. The category's type says whether it is income or expense.
    amount: rupiah().notNull(),
    categoryId: integer().notNull(),
    // Calendar date where the user is, YYYY-MM-DD.
    date: text().notNull(),
    note: text().notNull().default(''),
  },
  (t) => [
    index('transactions_date').on(t.userId, t.date),
    index('transactions_category').on(t.userId, t.categoryId),
    foreignKey({ columns: [t.userId, t.categoryId], foreignColumns: [categories.userId, categories.id] }),
    check('transactions_amount', sql`${t.amount} > 0`),
  ],
);

/** Rules that add the same transaction every month. */
export const recurring = pgTable(
  'recurring',
  {
    id,
    userId: userId(),
    amount: rupiah().notNull(),
    categoryId: integer().notNull(),
    note: text().notNull().default(''),
    // Day of the month. Kept apart from nextDate, so the 31st returns after a shorter month.
    day: integer().notNull(),
    // The next date to record, YYYY-MM-DD.
    nextDate: text().notNull(),
  },
  (t) => [
    index('recurring_category').on(t.userId, t.categoryId),
    foreignKey({ columns: [t.userId, t.categoryId], foreignColumns: [categories.userId, categories.id] }),
    check('recurring_amount', sql`${t.amount} > 0`),
  ],
);
