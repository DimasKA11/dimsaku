import { z } from 'zod';

import { accountInput, backupSchema, categoryType, transactionInput } from '@/lib/rules';

import * as accounts from './accounts';
import * as q from './queries';

/**
 * Everything the app can ask the server for. The app sends { action, input } to /api/data.
 *
 * To add one: write the query in queries.ts, then add a line here with what input it accepts.
 * `userId` comes from the login session, never from the request.
 */

const id = z.int().positive();
const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
const name = z.string().trim().min(1).max(30);
const none = z.object({});

/** The date where the user is. The server's own date can be a day off, but not more. */
const today = z.iso
  .date()
  .refine(
    (value) => Math.abs(Date.parse(value) - Date.now()) < 2 * 86_400_000,
    'Tanggal di perangkat ini salah',
  );

const action = <Input extends z.ZodType, Output>(
  input: Input,
  run: (userId: string, input: z.output<Input>) => Promise<Output>,
  ownerOnly = false,
) => ({ input, run, ownerOnly });

export const actions = {
  // Tabs. Repeats that are due get recorded first, so the numbers always include them.
  home: action(z.object({ month, today }), async (userId, { month, today }) => {
    await q.addDueRecurring(userId, today);
    const [balance, history, totals, { items }] = await Promise.all([
      q.getBalance(userId),
      q.getBalanceHistory(userId, today),
      q.getMonthTotals(userId, month),
      q.findTransactions(userId, { month }),
    ]);
    return { balance, history, totals, recent: items.slice(0, 5) };
  }),
  history: action(
    z.object({
      today,
      text: z.string().max(200).optional(),
      type: categoryType.optional(),
      month: month.optional(),
    }),
    async (userId, { today, ...filter }) => {
      await q.addDueRecurring(userId, today);
      return q.findTransactions(userId, filter);
    },
  ),
  stats: action(z.object({ lastMonth: month, today }), async (userId, { lastMonth, today }) => {
    await q.addDueRecurring(userId, today);
    return q.getMonthHistory(userId, lastMonth);
  }),

  // Transactions
  getTransaction: action(z.object({ id }), (userId, { id }) => q.getTransaction(userId, id)),
  saveTransaction: action(
    z.object({ id: id.optional(), values: transactionInput }),
    (userId, { id, values }) => q.saveTransaction(userId, values, id),
  ),
  deleteTransaction: action(z.object({ id }), (userId, { id }) => q.deleteTransaction(userId, id)),

  // Repeating transactions
  listRecurring: action(none, q.listRecurring),
  saveRecurring: action(z.object({ values: transactionInput, today }), (userId, { values, today }) =>
    q.saveRecurring(userId, values, today),
  ),
  deleteRecurring: action(z.object({ id }), (userId, { id }) => q.deleteRecurring(userId, id)),

  // Categories and budgets
  listCategories: action(none, async (userId) => q.listCategories(userId)),
  addCategory: action(z.object({ name, type: categoryType }), (userId, { name, type }) =>
    q.addCategory(userId, name, type),
  ),
  renameCategory: action(z.object({ id, name }), (userId, { id, name }) =>
    q.renameCategory(userId, id, name),
  ),
  countCategoryUse: action(z.object({ id }), (userId, { id }) => q.countCategoryUse(userId, id)),
  deleteCategory: action(z.object({ id, moveTo: id.optional() }), (userId, { id, moveTo }) =>
    q.deleteCategory(userId, id, moveTo),
  ),
  saveBudgets: action(z.array(z.object({ id, budget: z.int().min(0).max(999_999_999_999) })), q.saveBudgets),

  // Backup
  createBackup: action(none, (userId) => q.createBackup(userId)),
  restoreBackup: action(backupSchema, q.restoreBackup),

  // Accounts
  isOwner: action(none, (userId) => accounts.isOwner(userId)),
  listAccounts: action(none, async () => accounts.listAccounts(), true),
  saveAccount: action(
    accountInput.refine(
      ({ email }) => !accounts.isOwnerEmail(email),
      'Password pemilik diganti lewat LOGIN_PASSWORD di Vercel',
    ),
    (_, input) => accounts.saveAccount(input),
    true,
  ),
};

export type Actions = typeof actions;

const request = z.object({
  action: z.string().refine((value) => Object.hasOwn(actions, value)),
  input: z.unknown().default({}),
});

/** Checks the input, runs the action for this account, and turns the result into a response. */
export async function runAction(userId: string, body: unknown) {
  const parsed = request.safeParse(body);
  if (!parsed.success) return Response.json({ error: 'Permintaan tidak dikenal' }, { status: 400 });
  const { input, run, ownerOnly } = actions[parsed.data.action as keyof Actions];
  const checked = input.safeParse(parsed.data.input);
  if (!checked.success) return Response.json({ error: checked.error.issues[0].message }, { status: 400 });
  try {
    if (ownerOnly && !(await accounts.isOwner(userId)))
      return Response.json({ error: 'Hanya pemilik yang bisa mengatur akun' }, { status: 403 });
    const result = await (run as (userId: string, input: unknown) => Promise<unknown>)(userId, checked.data);
    return Response.json({ result: result ?? null });
  } catch (error) {
    // The full error holds the values that were saved, and those do not belong in a log.
    const { cause, name } = error as Error;
    console.error(`${parsed.data.action} failed:`, cause instanceof Error ? cause.message : name);
    return Response.json({ error: 'Terjadi kesalahan di server. Coba lagi.' }, { status: 500 });
  }
}
