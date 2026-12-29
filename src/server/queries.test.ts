import type { PGlite } from '@electric-sql/pglite';
import { eq } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { toDateString } from '@/lib/format';
import { parseBackup, type Backup } from '@/lib/rules';

import { actions, runAction } from './actions';
import { auth } from './auth';
import { db } from './db';
import * as q from './queries';
import { categories, recurring, session, transactions, user } from './schema';

// These run on PGlite, a real Postgres, so the SQL is the same as online.

const ANI = 'ani';
const BUDI = 'budi';

const category = async (userId: string, name: string) =>
  (await q.listCategories(userId)).find((c) => c.name === name)!.id;

/** Ids change on import, so compare without them. */
const withoutIds = async (backup: Backup) => {
  const names = new Map(backup.categories.map((c) => [c.id, c.name]));
  const row = ({ id, categoryId, ...rest }: { id: number; categoryId: number }) => ({
    ...rest,
    category: names.get(categoryId),
  });
  return {
    categories: backup.categories.map(({ id, ...rest }) => rest),
    transactions: backup.transactions.map(row),
    recurring: backup.recurring.map(row),
  };
};

beforeAll(() => migrate(db as never, { migrationsFolder: 'src/server/migrations' }));
// Without this the test run keeps waiting for the open database.
afterAll(() => (db as unknown as { $client: PGlite }).$client.close());
beforeEach(async () => {
  await db.delete(user);
  for (const id of [ANI, BUDI]) {
    await db.insert(user).values({ id, name: id, email: `${id}@example.com` });
    await q.addDefaultCategories(id);
  }
  const gaji = await category(ANI, 'Gaji');
  const makan = await category(ANI, 'Makan');
  await q.saveTransaction(ANI, { amount: 5_000_000, categoryId: gaji, date: '2026-11-30', note: '' });
  await q.saveTransaction(ANI, { amount: 15_000, categoryId: makan, date: '2026-12-01', note: 'Bakso' });
  await q.saveTransaction(ANI, { amount: 20_000, categoryId: makan, date: '2026-12-31', note: '' });
});

test('totals, history and lists', async () => {
  expect(await q.getBalance(ANI)).toBe(4_965_000);
  expect(await q.getBalanceHistory(ANI, '2026-12-02', 3)).toEqual([0, 5_000_000, 4_985_000, 4_985_000]);
  expect(await q.getMonthTotals(ANI, '2026-12')).toEqual([
    { id: await category(ANI, 'Makan'), name: 'Makan', type: 'expense', budget: null, total: 35_000 },
  ]);
  expect(await q.getMonthHistory(ANI, '2026-12', 3)).toEqual([
    { month: '2026-10', income: 0, expense: 0 },
    { month: '2026-11', income: 5_000_000, expense: 0 },
    { month: '2026-12', income: 0, expense: 35_000 },
  ]);
});

test('amounts above 2 billion fit', async () => {
  const categoryId = await category(ANI, 'Gaji');
  const amount = 999_999_999_999;
  await q.saveTransaction(ANI, { amount, categoryId, date: '2026-12-02', note: '' });
  expect(await q.getBalance(ANI)).toBe(amount + 4_965_000);
});

test('search covers notes, categories and amounts in every month', async () => {
  const found = async (text: string, type?: 'income' | 'expense') =>
    (await q.findTransactions(ANI, { text, type })).items.map((t) => t.amount);
  expect(await found('bakso')).toEqual([15_000]);
  expect(await found(' MAKAN ')).toEqual([20_000, 15_000]);
  expect(await found('20.000')).toEqual([20_000]);
  expect(await found('%')).toEqual([]);
  expect(await found("' or 1=1 --")).toEqual([]);
  expect(await found('')).toEqual([20_000, 15_000, 5_000_000]);
  expect(await found('', 'income')).toEqual([5_000_000]);
  expect(await q.findTransactions(ANI, { month: '2026-12' })).toMatchObject({
    count: 2,
    income: 0,
    expense: 35_000,
  });
});

test('categories: reuse, rename, and move before deleting', async () => {
  const makan = await category(ANI, 'Makan');
  expect(await q.addCategory(ANI, 'makan', 'expense')).toBe(makan);
  expect(await q.renameCategory(ANI, makan, 'transport')).toBe(false);
  expect(await q.renameCategory(ANI, makan, 'Jajan')).toBe(true);
  expect(await q.countCategoryUse(ANI, makan)).toEqual({ transactions: 2, recurring: 0 });
  await expect(q.deleteCategory(ANI, makan)).rejects.toThrow();
  await q.deleteCategory(ANI, makan, await category(ANI, 'Belanja'));
  expect(await q.getMonthTotals(ANI, '2026-12')).toMatchObject([{ name: 'Belanja', total: 35_000 }]);
});

test('budgets show up without spending, and zero removes them', async () => {
  const id = await category(ANI, 'Tagihan');
  await q.saveBudgets(ANI, [{ id, budget: 500_000 }]);
  expect(await q.getMonthTotals(ANI, '2027-01')).toMatchObject([
    { name: 'Tagihan', total: 0, budget: 500_000 },
  ]);
  await q.saveBudgets(ANI, [{ id, budget: 0 }]);
  expect(await q.getMonthTotals(ANI, '2027-01')).toEqual([]);
});

test('repeats catch up on missed months once, also with two devices at the same time', async () => {
  const categoryId = await category(ANI, 'Tagihan');
  const values = { amount: 1_000, categoryId, date: '2026-12-31', note: 'Kos' };
  await q.saveRecurring(ANI, values, '2026-12-31');
  await Promise.all([q.addDueRecurring(ANI, '2027-03-31'), q.addDueRecurring(ANI, '2027-03-31')]);
  const { items } = await q.findTransactions(ANI, { text: 'kos' });
  expect(items.map((t) => t.date)).toEqual(['2027-03-31', '2027-02-28', '2027-01-31', '2026-12-31']);
  expect(await q.listRecurring(ANI)).toMatchObject([{ nextDate: '2027-04-30', day: 31 }]);
});

test('a backup from the offline app can be imported, and a broken one changes nothing', async () => {
  const offline = parseBackup(
    JSON.stringify({
      app: 'dompehku',
      version: 1,
      categories: [
        { id: 1, name: 'Makan', type: 'expense', budget: 900 },
        { id: 8, name: 'Gaji', type: 'income' },
      ],
      transactions: Array.from({ length: 1201 }, (_, i) => ({
        id: i + 1,
        amount: 10,
        categoryId: i ? 1 : 8,
        date: '2026-10-01',
        note: `${i}`,
      })),
      recurring: [{ id: 1, amount: 5, categoryId: 1, note: '', day: 31, nextDate: '2027-01-31' }],
    }),
  );
  await q.restoreBackup(ANI, offline);
  const saved = await q.createBackup(ANI);
  expect(await withoutIds(saved)).toEqual(await withoutIds(offline));

  const broken = { ...offline, transactions: [{ ...offline.transactions[0], categoryId: 99 }] };
  await expect(q.restoreBackup(ANI, broken)).rejects.toThrow();
  expect(await q.createBackup(ANI)).toEqual(saved);
});

describe('accounts', () => {
  test('nothing of one account can be seen by another', async () => {
    const makan = await category(ANI, 'Makan');
    await q.saveRecurring(ANI, { amount: 1, categoryId: makan, date: '2026-12-01', note: '' }, '2026-12-01');
    const [{ id }] = (await q.findTransactions(ANI, {})).items;
    expect(await q.getBalance(BUDI)).toBe(0);
    expect(await q.getBalanceHistory(BUDI, '2026-12-31', 1)).toEqual([0, 0]);
    expect(await q.getMonthTotals(BUDI, '2026-12')).toEqual([]);
    expect(await q.getMonthHistory(BUDI, '2026-12', 1)).toEqual([
      { month: '2026-12', income: 0, expense: 0 },
    ]);
    expect(await q.findTransactions(BUDI, {})).toEqual({ count: 0, income: 0, expense: 0, items: [] });
    expect(await q.getTransaction(BUDI, id)).toBeNull();
    expect(await q.countCategoryUse(BUDI, makan)).toEqual({ transactions: 0, recurring: 0 });
    expect(await q.listRecurring(BUDI)).toEqual([]);
    expect((await q.listCategories(BUDI)).some((c) => c.id === makan)).toBe(false);
    expect((await q.createBackup(BUDI)).transactions).toEqual([]);
  });

  test('nothing of one account can be changed by another', async () => {
    const makan = await category(ANI, 'Makan');
    const own = await category(BUDI, 'Makan');
    const values = { amount: 1, categoryId: own, date: '2026-12-01', note: 'x' };
    await q.saveRecurring(ANI, { ...values, categoryId: makan }, '2026-12-01');
    const [{ id }] = (await q.findTransactions(ANI, {})).items;
    const [rule] = await q.listRecurring(ANI);
    const before = await q.createBackup(ANI);

    await q.saveTransaction(BUDI, values, id);
    await q.deleteTransaction(BUDI, id);
    await q.renameCategory(BUDI, makan, 'Dicuri');
    await q.saveBudgets(BUDI, [{ id: makan, budget: 1 }]);
    await q.deleteCategory(BUDI, makan, own);
    await q.deleteRecurring(BUDI, rule.id);
    await q.addDueRecurring(BUDI, '2028-01-01');
    await q.restoreBackup(BUDI, before);
    // The database itself refuses a category that belongs to someone else.
    await expect(q.saveTransaction(BUDI, { ...values, categoryId: makan })).rejects.toThrow();
    await expect(q.saveRecurring(BUDI, { ...values, categoryId: makan }, '2026-12-01')).rejects.toThrow();

    expect(await q.createBackup(ANI)).toEqual(before);
  });

  test('deleting an account deletes its data and nothing else', async () => {
    await db.delete(user).where(eq(user.id, ANI));
    for (const table of [categories, transactions, recurring])
      expect(await db.select().from(table).where(eq(table.userId, ANI))).toEqual([]);
    expect(await q.listCategories(BUDI)).toHaveLength(10);
  });
});

describe('requests', () => {
  const send = async (body: unknown) => {
    const response = await runAction(ANI, body);
    return { status: response.status, ...(await response.json()) };
  };

  test('runs an action and returns its result', async () => {
    const today = toDateString(new Date());
    const home = await send({ action: 'home', input: { month: '2026-12', today } });
    expect(home).toMatchObject({ status: 200, result: { balance: 4_965_000 } });
    expect(home.result.history).toHaveLength(31);
    expect(await send({ action: 'listCategories' })).toMatchObject({ status: 200 });
    expect(Object.keys(actions)).toHaveLength(20);
  });

  test('refuses unknown actions and invalid input', async () => {
    const values = { amount: -5, categoryId: 1, date: '2026-12-01', note: '' };
    for (const body of [
      null,
      { action: 'hapusSemua' },
      { action: 'toString' },
      { action: 'home', input: { month: '2026-13', today: toDateString(new Date()) } },
      { action: 'home', input: { month: '2026-12', today: '2099-01-01' } },
      { action: 'getTransaction', input: { id: '1 or 1=1' } },
    ])
      expect((await send(body)).status).toBe(400);
    expect(await send({ action: 'saveTransaction', input: { values } })).toEqual({
      status: 400,
      error: 'Isi nominal',
    });
  });

  test('only the owner can see and add accounts', async () => {
    const input = { email: ' Citra@Example.com ', password: 'sandi-panjang-1' };
    const count = async () => (await db.select().from(user)).length;
    process.env.LOGIN_EMAIL = 'budi@example.com';
    expect(await send({ action: 'isOwner' })).toEqual({ status: 200, result: false });
    expect((await send({ action: 'listAccounts' })).status).toBe(403);
    expect((await send({ action: 'saveAccount', input })).status).toBe(403);
    expect(await count()).toBe(2);

    process.env.LOGIN_EMAIL = 'Ani@example.com';
    expect((await send({ action: 'saveAccount', input: { ...input, password: 'pendek' } })).status).toBe(400);
    expect(
      (await send({ action: 'saveAccount', input: { ...input, email: 'ani@example.com' } })).status,
    ).toBe(400);
    const signIn = (password: string) =>
      auth.api.signInEmail({ body: { email: 'citra@example.com', password } }).then(
        () => true,
        () => false,
      );
    expect((await send({ action: 'saveAccount', input })).status).toBe(200);
    expect(await count()).toBe(3);
    expect(await signIn(input.password)).toBe(true);
    const citra = (await db.select().from(user)).find((u) => u.email === 'citra@example.com')!;
    expect(await q.listCategories(citra.id)).not.toHaveLength(0);
    expect(await q.getBalance(citra.id)).toBe(0);

    // A new password replaces the old one, ends the sessions, and keeps the records.
    expect(await db.select().from(session)).toHaveLength(1);
    expect(
      (await send({ action: 'saveAccount', input: { ...input, password: 'sandi-panjang-2' } })).status,
    ).toBe(200);
    expect(await db.select().from(session)).toHaveLength(0);
    expect([await signIn(input.password), await signIn('sandi-panjang-2')]).toEqual([false, true]);
    expect(await count()).toBe(3);
    delete process.env.LOGIN_EMAIL;
  });

  test('hides the details of a server error', async () => {
    const log = jest.spyOn(console, 'error').mockImplementation();
    const values = { amount: 5, categoryId: 999_999, date: '2026-12-01', note: 'rahasia' };
    const answer = await send({ action: 'saveTransaction', input: { values } });
    expect(answer).toEqual({ status: 500, error: 'Terjadi kesalahan di server. Coba lagi.' });
    expect(JSON.stringify(log.mock.calls)).not.toContain('rahasia');
    log.mockRestore();
  });
});
