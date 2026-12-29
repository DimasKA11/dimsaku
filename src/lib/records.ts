import { dayInMonth, shiftDay, shiftMonth } from '@/lib/format';
import { firstRepeat, SEARCH_LIMIT, type Backup, type TransactionInput } from '@/lib/rules';

/**
 * All money data of one account, and everything the app can do with it.
 *
 * This runs on the user's device, because the server only has a locked copy it cannot read.
 * The functions work on plain lists and may change them. src/lib/vault.ts saves what changed.
 */
export type Records = Pick<Backup, 'categories' | 'transactions' | 'recurring'>;
export type CategoryType = Records['categories'][number]['type'];

// ---------- Helpers ----------

const nextId = (rows: { id: number }[]) => rows.reduce((highest, { id }) => Math.max(highest, id), 0) + 1;

const sum = <T>(rows: T[], amount: (row: T) => number) => rows.reduce((total, row) => total + amount(row), 0);

/** Adds the name and type of the category to each row. */
function withCategory<T extends { categoryId: number }>({ categories }: Records, rows: T[]) {
  const byId = new Map(categories.map((category) => [category.id, category]));
  return rows.map((row) => {
    const { name, type } = byId.get(row.categoryId)!;
    return { ...row, category: name, type };
  });
}

const totals = (rows: { type: CategoryType; amount: number }[]) => ({
  income: sum(rows, (row) => (row.type === 'income' ? row.amount : 0)),
  expense: sum(rows, (row) => (row.type === 'expense' ? row.amount : 0)),
});

/** Every row must point to a category that exists, or the totals would silently miss it. */
function checkCategories({ categories }: Pick<Records, 'categories'>, rows: { categoryId: number }[]) {
  const ids = new Set(categories.map(({ id }) => id));
  if (rows.some(({ categoryId }) => !ids.has(categoryId))) throw new Error('Kategori tidak ditemukan');
}

// ---------- Transactions ----------

/** The balance at the end of each day, oldest first: `days` days ago up to and including lastDay. */
export function getBalanceHistory(records: Records, lastDay: string, days = 30) {
  const start = shiftDay(lastDay, -days);
  const perDay = new Map<string, number>();
  for (const { date, type, amount } of withCategory(records, records.transactions)) {
    const day = date < start ? start : date;
    perDay.set(day, (perDay.get(day) ?? 0) + (type === 'income' ? amount : -amount));
  }
  let balance = 0;
  return Array.from(
    { length: days + 1 },
    (_, i) => (balance += perDay.get(shiftDay(lastDay, i - days)) ?? 0),
  );
}

/** Totals per category for a YYYY-MM month, largest first. Budgeted categories appear even at zero. */
export function getMonthTotals({ categories, transactions }: Records, month: string) {
  const spent = new Map<number, number>();
  for (const { date, categoryId, amount } of transactions)
    if (date.startsWith(month)) spent.set(categoryId, (spent.get(categoryId) ?? 0) + amount);
  return categories
    .map((category) => ({ ...category, total: spent.get(category.id) ?? 0 }))
    .filter(({ total, budget }) => total > 0 || budget !== null)
    .sort((a, b) => b.total - a.total || a.id - b.id);
}

export type MonthTotal = { month: string; income: number; expense: number };

/** Totals for a run of months ending at lastMonth, oldest first. Empty months are zero. */
export function getMonthHistory(records: Records, lastMonth: string, count = 6): MonthTotal[] {
  const rows = withCategory(records, records.transactions);
  return Array.from({ length: count }, (_, i) => {
    const month = shiftMonth(lastMonth, i - count + 1);
    return { month, ...totals(rows.filter(({ date }) => date.startsWith(month))) };
  });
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
export function findTransactions(records: Records, { text = '', type, month }: TransactionFilter) {
  const query = text.trim().toLowerCase();
  const amount = /^[\d.]{1,15}$/.test(query) ? Number(query.replaceAll('.', '')) : 0;
  const items = withCategory(records, records.transactions)
    .filter(
      (row) =>
        (!month || row.date.startsWith(month)) &&
        (!type || row.type === type) &&
        (row.note.toLowerCase().includes(query) ||
          row.category.toLowerCase().includes(query) ||
          row.amount === amount),
    )
    .sort((a, b) => (a.date === b.date ? b.id - a.id : a.date < b.date ? 1 : -1));
  return { count: items.length, ...totals(items), items: month ? items : items.slice(0, SEARCH_LIMIT) };
}

export type TransactionItem = ReturnType<typeof findTransactions>['items'][number];

// ---------- Categories ----------

const DEFAULT_CATEGORIES = {
  expense: ['Makan', 'Transport', 'Belanja', 'Tagihan', 'Kesehatan', 'Hiburan', 'Lainnya'],
  income: ['Gaji', 'Bonus', 'Lainnya'],
};

/** What a new account starts with. */
export function newRecords(): Records {
  const records: Records = { categories: [], transactions: [], recurring: [] };
  for (const type of ['expense', 'income'] as const)
    for (const name of DEFAULT_CATEGORIES[type])
      records.categories.push({ id: nextId(records.categories), name, type, budget: null });
  return records;
}

const sameName = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

// ---------- Repeating transactions ----------

/** Records every repeat up to today, including months when the app was never opened. */
export function addDueRecurring({ transactions, recurring }: Records, today: string) {
  for (const rule of recurring) {
    const { amount, categoryId, note, day } = rule;
    while (rule.nextDate <= today) {
      transactions.push({ id: nextId(transactions), amount, categoryId, note, date: rule.nextDate });
      rule.nextDate = dayInMonth(shiftMonth(rule.nextDate.slice(0, 7), 1), day);
    }
  }
}

// ---------- Actions ----------

/**
 * What the screens can ask for with api('name', input).
 * To add one, add a function here: the first argument is always the records of this account.
 */
export const recordActions = {
  // Tabs. Repeats that are due get recorded first, so the numbers always include them.
  home(records: Records, { month, today }: { month: string; today: string }) {
    addDueRecurring(records, today);
    const { income, expense } = totals(withCategory(records, records.transactions));
    return {
      balance: income - expense,
      history: getBalanceHistory(records, today),
      totals: getMonthTotals(records, month),
      recent: findTransactions(records, { month }).items.slice(0, 5),
    };
  },
  history(records: Records, { today, ...filter }: TransactionFilter & { today: string }) {
    addDueRecurring(records, today);
    return findTransactions(records, filter);
  },
  stats(records: Records, { lastMonth, today }: { lastMonth: string; today: string }) {
    addDueRecurring(records, today);
    return getMonthHistory(records, lastMonth);
  },

  // Transactions
  /** One transaction to fill the edit form, or null when it no longer exists. */
  getTransaction(records: Records, { id }: { id: number }) {
    const found = records.transactions.filter((row) => row.id === id);
    return withCategory(records, found)[0] ?? null;
  },
  /** With an id it changes that transaction, without one it adds a new one. */
  saveTransaction(records: Records, { id, values }: { id?: number; values: TransactionInput }) {
    checkCategories(records, [values]);
    const { transactions } = records;
    if (id === undefined) transactions.push({ id: nextId(transactions), ...values });
    else records.transactions = transactions.map((row) => (row.id === id ? { id, ...values } : row));
  },
  deleteTransaction(records: Records, { id }: { id: number }) {
    records.transactions = records.transactions.filter((row) => row.id !== id);
  },

  // Repeating transactions
  /** The next one due first. */
  listRecurring: (records: Records) =>
    withCategory(records, records.recurring).sort((a, b) =>
      a.nextDate === b.nextDate ? a.id - b.id : a.nextDate < b.nextDate ? -1 : 1,
    ),
  /** Saves a transaction and repeats it every month from then on. */
  saveRecurring(records: Records, { values, today }: { values: TransactionInput; today: string }) {
    recordActions.saveTransaction(records, { values });
    const { date, ...rest } = values;
    records.recurring.push({
      id: nextId(records.recurring),
      ...rest,
      day: Number(date.slice(8)),
      nextDate: firstRepeat(date, today),
    });
  },
  /** Stops repeating. Transactions already recorded stay. */
  deleteRecurring(records: Records, { id }: { id: number }) {
    records.recurring = records.recurring.filter((row) => row.id !== id);
  },

  // Categories and budgets
  listCategories: (records: Records) => records.categories,
  /** Returns the id of the category, reusing one that already has this name. */
  addCategory({ categories }: Records, { name, type }: { name: string; type: CategoryType }) {
    const existing = categories.find((c) => c.type === type && sameName(c.name, name.trim()));
    if (existing) return existing.id;
    const id = nextId(categories);
    categories.push({ id, name: name.trim(), type, budget: null });
    return id;
  },
  /** Returns false when another category of the same type already has this name. */
  renameCategory({ categories }: Records, { id, name }: { id: number; name: string }) {
    const category = categories.find((c) => c.id === id);
    if (!category) return true;
    if (categories.some((c) => c.id !== id && c.type === category.type && sameName(c.name, name.trim())))
      return false;
    category.name = name.trim();
    return true;
  },
  /** How many transactions and recurring transactions point to a category. */
  countCategoryUse: ({ transactions, recurring }: Records, { id }: { id: number }) => ({
    transactions: transactions.filter((row) => row.categoryId === id).length,
    recurring: recurring.filter((row) => row.categoryId === id).length,
  }),
  /** Deletes a category after moving what uses it. Without moveTo it throws if the category is in use. */
  deleteCategory(records: Records, { id, moveTo }: { id: number; moveTo?: number }) {
    const rows = [...records.transactions, ...records.recurring];
    if (moveTo) for (const row of rows) if (row.categoryId === id) row.categoryId = moveTo;
    records.categories = records.categories.filter((c) => c.id !== id);
    checkCategories(records, rows);
  },
  /** Saves the monthly limit of each category. Zero removes it. */
  saveBudgets({ categories }: Records, budgets: { id: number; budget: number }[]) {
    for (const { id, budget } of budgets)
      for (const category of categories) if (category.id === id) category.budget = budget || null;
  },

  // Backup
  /** All data of this account, in the same format as the offline app. */
  createBackup: (records: Records): Backup => ({ app: 'dompehku', version: 1, ...records }),
  /** Replaces all data of this account. A broken file throws, and then nothing is saved. */
  restoreBackup(records: Records, { categories, transactions, recurring }: Backup) {
    checkCategories({ categories }, [...transactions, ...recurring]);
    Object.assign(records, { categories, transactions, recurring });
  },
};
