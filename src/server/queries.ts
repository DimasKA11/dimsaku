import { and, asc, count, desc, eq, getTableColumns, gte, isNotNull, lte, or, sql } from 'drizzle-orm';

import { dayInMonth, shiftDay, shiftMonth } from '@/lib/format';
import { firstRepeat, SEARCH_LIMIT, type Backup, type TransactionInput } from '@/lib/rules';

import { db } from './db';
import { categories, recurring, transactions } from './schema';

/**
 * Every read and write of the money data in the online database.
 *
 * The first argument is always the id of the account, and every query filters on it.
 * Leaving that out of a new query shows one person's money to another, so give each new
 * function a check in the "accounts" test in queries.test.ts.
 */

export type CategoryType = (typeof categories.$inferSelect)['type'];
type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

// ---------- Transactions ----------

/** Text dates sort like real dates, and no month goes past the 31st. */
const inMonth = (month: string) =>
  and(gte(transactions.date, `${month}-01`), lte(transactions.date, `${month}-31`));

/** Postgres returns totals as text, because they can be larger than a JavaScript number. */
const total = (value: ReturnType<typeof sql>) => sql<number>`coalesce(sum(${value}), 0)`.mapWith(Number);

/** Income minus expenses of the selected rows. */
const net = total(
  sql`case when ${categories.type} = 'income' then ${transactions.amount} else -${transactions.amount} end`,
);
const income = total(sql`case when ${categories.type} = 'income' then ${transactions.amount} end`);
const expense = total(sql`case when ${categories.type} = 'expense' then ${transactions.amount} end`);

/** Income minus expenses over all months. */
export async function getBalance(userId: string) {
  const [row] = await db
    .select({ balance: net })
    .from(transactions)
    .innerJoin(categories, eq(categories.id, transactions.categoryId))
    .where(eq(transactions.userId, userId));
  return row.balance;
}

/** The balance at the end of each day, oldest first: `days` days ago up to and including lastDay. */
export async function getBalanceHistory(userId: string, lastDay: string, days = 30) {
  const rows = await db
    .select({ date: transactions.date, net })
    .from(transactions)
    .innerJoin(categories, eq(categories.id, transactions.categoryId))
    .where(and(eq(transactions.userId, userId), lte(transactions.date, lastDay)))
    .groupBy(transactions.date)
    .orderBy(asc(transactions.date));
  let balance = 0;
  let next = 0;
  return Array.from({ length: days + 1 }, (_, i) => {
    const day = shiftDay(lastDay, i - days);
    while (next < rows.length && rows[next].date <= day) balance += rows[next++].net;
    return balance;
  });
}

/** Totals per category for a YYYY-MM month, largest first. Budgeted categories appear even at zero. */
export function getMonthTotals(userId: string, month: string) {
  const spent = total(sql`${transactions.amount}`);
  return db
    .select({
      id: categories.id,
      name: categories.name,
      type: categories.type,
      budget: categories.budget,
      total: spent,
    })
    .from(categories)
    .leftJoin(transactions, and(eq(transactions.categoryId, categories.id), inMonth(month)))
    .where(eq(categories.userId, userId))
    .groupBy(categories.id)
    .having(or(sql`${spent} > 0`, isNotNull(categories.budget)))
    .orderBy(desc(spent), asc(categories.id));
}

export type MonthTotal = { month: string; income: number; expense: number };

/** Totals for a run of months ending at lastMonth, oldest first. Empty months are zero. */
export async function getMonthHistory(userId: string, lastMonth: string, count = 6): Promise<MonthTotal[]> {
  const months = Array.from({ length: count }, (_, i) => shiftMonth(lastMonth, i - count + 1));
  const month = sql<string>`substr(${transactions.date}, 1, 7)`;
  const rows = await db
    .select({ month, income, expense })
    .from(transactions)
    .innerJoin(categories, eq(categories.id, transactions.categoryId))
    .where(
      and(
        eq(transactions.userId, userId),
        gte(transactions.date, `${months[0]}-01`),
        lte(transactions.date, `${lastMonth}-31`),
      ),
    )
    .groupBy(month);
  return months.map((m) => rows.find((row) => row.month === m) ?? { month: m, income: 0, expense: 0 });
}

type TransactionFilter = {
  /** Found in the note or category name, or equal to the amount. */
  text?: string;
  type?: CategoryType;
  /** YYYY-MM. Leave out to search every month. */
  month?: string;
};

/**
 * Transactions that match every given filter, newest first, with how many there are and their totals.
 * Over all months, `items` holds only the newest ones. The count and totals always cover every match.
 */
export async function findTransactions(userId: string, { text = '', type, month }: TransactionFilter) {
  const query = text.trim();
  // strpos has no wildcards, so % and _ are searched as typed.
  const contains = (column: typeof transactions.note | typeof categories.name) =>
    sql`strpos(lower(${column}), lower(${query}::text)) > 0`;
  const amount = /^[\d.]{1,15}$/.test(query) ? Number(query.replaceAll('.', '')) : 0;
  const matches = and(
    eq(transactions.userId, userId),
    or(contains(transactions.note), contains(categories.name), eq(transactions.amount, amount)),
    type && eq(categories.type, type),
    month ? inMonth(month) : undefined,
  );

  const [summary] = await db
    .select({ count: count(), income, expense })
    .from(transactions)
    .innerJoin(categories, eq(categories.id, transactions.categoryId))
    .where(matches);
  const rows = db
    .select({
      id: transactions.id,
      amount: transactions.amount,
      date: transactions.date,
      note: transactions.note,
      categoryId: categories.id,
      category: categories.name,
      type: categories.type,
    })
    .from(transactions)
    .innerJoin(categories, eq(categories.id, transactions.categoryId))
    .where(matches)
    .orderBy(desc(transactions.date), desc(transactions.id));
  return { ...summary, items: await (month ? rows : rows.limit(SEARCH_LIMIT)) };
}

export type TransactionItem = Awaited<ReturnType<typeof findTransactions>>['items'][number];

/** One transaction to fill the edit form, or null when it no longer exists. */
export async function getTransaction(userId: string, id: number) {
  const [row] = await db
    .select({
      amount: transactions.amount,
      categoryId: transactions.categoryId,
      date: transactions.date,
      note: transactions.note,
      type: categories.type,
    })
    .from(transactions)
    .innerJoin(categories, eq(categories.id, transactions.categoryId))
    .where(and(eq(transactions.userId, userId), eq(transactions.id, id)));
  return row ?? null;
}

/** With an id it changes that transaction, without one it adds a new one. */
export async function saveTransaction(userId: string, input: TransactionInput, id?: number) {
  if (id === undefined) await db.insert(transactions).values({ ...input, userId });
  else
    await db
      .update(transactions)
      .set(input)
      .where(and(eq(transactions.userId, userId), eq(transactions.id, id)));
}

export async function deleteTransaction(userId: string, id: number) {
  await db.delete(transactions).where(and(eq(transactions.userId, userId), eq(transactions.id, id)));
}

// ---------- Categories ----------

const DEFAULT_CATEGORIES = {
  expense: ['Makan', 'Transport', 'Belanja', 'Tagihan', 'Kesehatan', 'Hiburan', 'Lainnya'],
  income: ['Gaji', 'Bonus', 'Lainnya'],
};

/** Runs once, when an account is made. */
export async function addDefaultCategories(userId: string) {
  await db
    .insert(categories)
    .values([
      ...DEFAULT_CATEGORIES.expense.map((name) => ({ userId, name, type: 'expense' as const })),
      ...DEFAULT_CATEGORIES.income.map((name) => ({ userId, name, type: 'income' as const })),
    ]);
}

/** All categories of both types, oldest first. */
export function listCategories(userId: string) {
  return db
    .select({ id: categories.id, name: categories.name, type: categories.type, budget: categories.budget })
    .from(categories)
    .where(eq(categories.userId, userId))
    .orderBy(asc(categories.id));
}

/** Returns the id of the category, reusing one that already has this name. */
export async function addCategory(userId: string, name: string, type: CategoryType) {
  const existing = (await listCategories(userId)).find(
    (c) => c.type === type && c.name.toLowerCase() === name.toLowerCase(),
  );
  if (existing) return existing.id;
  const [added] = await db.insert(categories).values({ userId, name, type }).returning({ id: categories.id });
  return added.id;
}

/** Returns false when another category of the same type already has this name. */
export async function renameCategory(userId: string, id: number, name: string) {
  const all = await listCategories(userId);
  const type = all.find((c) => c.id === id)?.type;
  if (all.some((c) => c.id !== id && c.type === type && c.name.toLowerCase() === name.toLowerCase()))
    return false;
  await db
    .update(categories)
    .set({ name })
    .where(and(eq(categories.userId, userId), eq(categories.id, id)));
  return true;
}

/** How many transactions and recurring transactions point to a category. */
export async function countCategoryUse(userId: string, id: number) {
  const countIn = async (table: typeof transactions | typeof recurring) => {
    const [row] = await db
      .select({ count: count() })
      .from(table)
      .where(and(eq(table.userId, userId), eq(table.categoryId, id)));
    return row.count;
  };
  return { transactions: await countIn(transactions), recurring: await countIn(recurring) };
}

/** Deletes a category after moving what uses it. Without moveTo it throws if the category is in use. */
export async function deleteCategory(userId: string, id: number, moveTo?: number) {
  await db.transaction(async (tx) => {
    if (moveTo) {
      for (const table of [transactions, recurring])
        await tx
          .update(table)
          .set({ categoryId: moveTo })
          .where(and(eq(table.userId, userId), eq(table.categoryId, id)));
    }
    await tx.delete(categories).where(and(eq(categories.userId, userId), eq(categories.id, id)));
  });
}

/** Saves the monthly limit of each category. Zero removes it. */
export async function saveBudgets(userId: string, budgets: { id: number; budget: number }[]) {
  await db.transaction(async (tx) => {
    for (const { id, budget } of budgets)
      await tx
        .update(categories)
        .set({ budget: budget || null })
        .where(and(eq(categories.userId, userId), eq(categories.id, id)));
  });
}

// ---------- Repeating transactions ----------

/** Saves a transaction and repeats it every month from then on. */
export async function saveRecurring(userId: string, input: TransactionInput, today: string) {
  const { amount, categoryId, note, date } = input;
  await db.transaction(async (tx) => {
    await tx.insert(transactions).values({ ...input, userId });
    await tx.insert(recurring).values({
      userId,
      amount,
      categoryId,
      note,
      day: Number(date.slice(8)),
      nextDate: firstRepeat(date, today),
    });
  });
}

/** All repeating transactions, the next one due first. */
export function listRecurring(userId: string) {
  return db
    .select({
      id: recurring.id,
      amount: recurring.amount,
      note: recurring.note,
      day: recurring.day,
      nextDate: recurring.nextDate,
      categoryId: categories.id,
      category: categories.name,
      type: categories.type,
    })
    .from(recurring)
    .innerJoin(categories, eq(categories.id, recurring.categoryId))
    .where(eq(recurring.userId, userId))
    .orderBy(asc(recurring.nextDate), asc(recurring.id));
}

/** Stops repeating. Transactions already recorded stay. */
export async function deleteRecurring(userId: string, id: number) {
  await db.delete(recurring).where(and(eq(recurring.userId, userId), eq(recurring.id, id)));
}

/** Records every repeat up to today, including months when the app was never opened. */
export async function addDueRecurring(userId: string, today: string) {
  await db.transaction(async (tx) => {
    // The lock makes a second device wait, so opening the app on both does not record a repeat twice.
    const due = await tx
      .select()
      .from(recurring)
      .where(and(eq(recurring.userId, userId), lte(recurring.nextDate, today)))
      .for('update');
    for (const { id, day, amount, categoryId, note, nextDate: first } of due) {
      const dates: string[] = [];
      let nextDate = first;
      while (nextDate <= today) {
        dates.push(nextDate);
        nextDate = dayInMonth(shiftMonth(nextDate.slice(0, 7), 1), day);
      }
      await insertAll(
        tx,
        transactions,
        dates.map((date) => ({ userId, amount, categoryId, note, date })),
      );
      await tx.update(recurring).set({ nextDate }).where(eq(recurring.id, id));
    }
  });
}

// ---------- Backup ----------

/** All data of one account, in the same format as the offline app. */
export async function createBackup(userId: string): Promise<Backup> {
  const { userId: _t, ...transactionColumns } = getTableColumns(transactions);
  const { userId: _r, ...recurringColumns } = getTableColumns(recurring);
  return {
    app: 'dompehku',
    version: 1,
    categories: await listCategories(userId),
    transactions: await db
      .select(transactionColumns)
      .from(transactions)
      .where(eq(transactions.userId, userId))
      .orderBy(asc(transactions.id)),
    recurring: await db
      .select(recurringColumns)
      .from(recurring)
      .where(eq(recurring.userId, userId))
      .orderBy(asc(recurring.id)),
  };
}

/** Replaces all data of one account. Any failure rolls back, so the old data stays. */
export async function restoreBackup(userId: string, backup: Backup) {
  await db.transaction(async (tx) => {
    await tx.delete(recurring).where(eq(recurring.userId, userId));
    await tx.delete(transactions).where(eq(transactions.userId, userId));
    await tx.delete(categories).where(eq(categories.userId, userId));

    // Ids in the file can already belong to someone else, so every row gets a new one.
    const newId = new Map<number, number>();
    for (const { id, ...category } of backup.categories) {
      const [added] = await tx
        .insert(categories)
        .values({ ...category, userId })
        .returning({ id: categories.id });
      newId.set(id, added.id);
    }
    const move = <T extends { id: number; categoryId: number }>({ id, categoryId, ...row }: T) => {
      const moved = newId.get(categoryId);
      if (!moved) throw new Error('The backup uses a category it does not contain');
      return { ...row, userId, categoryId: moved };
    };
    await insertAll(tx, transactions, backup.transactions.map(move));
    await insertAll(tx, recurring, backup.recurring.map(move));
  });
}

/** Inserts in chunks, because Postgres limits how many values fit in one statement. */
async function insertAll<T extends typeof transactions | typeof recurring>(
  tx: Transaction,
  table: T,
  rows: T['$inferInsert'][],
) {
  for (let i = 0; i < rows.length; i += 1000) await tx.insert(table).values(rows.slice(i, i + 1000) as never);
}
