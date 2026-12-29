import { newRecords, recordActions as act, type Records } from '@/lib/records';
import { parseBackup } from '@/lib/rules';

let records: Records;
const category = (name: string) => records.categories.find((c) => c.name === name)!.id;
const add = (amount: number, name: string, date: string, note = '') =>
  act.saveTransaction(records, { values: { amount, categoryId: category(name), date, note } });

beforeEach(() => {
  records = newRecords();
  add(5_000_000, 'Gaji', '2026-11-30');
  add(15_000, 'Makan', '2026-12-01', 'Bakso');
  add(20_000, 'Makan', '2026-12-31');
});

test('totals, history and lists', () => {
  const home = act.home(records, { month: '2026-12', today: '2026-12-02' });
  expect(home.balance).toBe(4_965_000);
  expect(home.history).toHaveLength(31);
  // What happened before the first day still counts, and what comes after the last day does not.
  expect(home.history.slice(-4)).toEqual([0, 5_000_000, 4_985_000, 4_985_000]);
  expect(act.home(records, { month: '2026-12', today: '2027-06-01' }).history[0]).toBe(4_965_000);
  expect(home.totals).toEqual([
    { id: category('Makan'), name: 'Makan', type: 'expense', budget: null, total: 35_000 },
  ]);
  expect(home.recent.map((t) => t.date)).toEqual(['2026-12-31', '2026-12-01']);
  expect(act.stats(records, { lastMonth: '2026-12', today: '2026-12-02' }).slice(-3)).toEqual([
    { month: '2026-10', income: 0, expense: 0 },
    { month: '2026-11', income: 5_000_000, expense: 0 },
    { month: '2026-12', income: 0, expense: 35_000 },
  ]);
});

test('search covers notes, categories and amounts in every month', () => {
  const find = (filter: object) => act.history(records, { today: '2026-12-31', ...filter });
  const found = (text: string, type?: 'income' | 'expense') =>
    find({ text, type }).items.map((t) => t.amount);
  expect(found('bakso')).toEqual([15_000]);
  expect(found(' MAKAN ')).toEqual([20_000, 15_000]);
  expect(found('20.000')).toEqual([20_000]);
  expect(found('%')).toEqual([]);
  expect(found('')).toEqual([20_000, 15_000, 5_000_000]);
  expect(found('', 'income')).toEqual([5_000_000]);
  expect(find({ month: '2026-12' })).toMatchObject({ count: 2, income: 0, expense: 35_000 });
  for (let i = 0; i < 120; i++) add(1, 'Makan', '2026-12-05');
  // The list over all months is cut off, but its count and totals are not.
  expect(find({})).toMatchObject({ count: 123, expense: 35_120 });
  expect(find({}).items).toHaveLength(100);
  expect(find({ month: '2026-12' }).items).toHaveLength(122);
});

test('changing and deleting a transaction', () => {
  const [{ id }] = act.history(records, { today: '2026-12-31', text: 'bakso' }).items;
  const values = { amount: 9_000, categoryId: category('Belanja'), date: '2026-12-03', note: 'Sabun' };
  act.saveTransaction(records, { id, values });
  expect(act.getTransaction(records, { id })).toMatchObject({ ...values, type: 'expense' });
  expect(() => act.saveTransaction(records, { values: { ...values, categoryId: 99 } })).toThrow();
  act.deleteTransaction(records, { id });
  expect(act.getTransaction(records, { id })).toBeNull();
  expect(records.transactions).toHaveLength(2);
});

test('categories: reuse, rename, and move before deleting', () => {
  const makan = category('Makan');
  expect(act.addCategory(records, { name: 'makan ', type: 'expense' })).toBe(makan);
  expect(act.addCategory(records, { name: 'Kopi', type: 'expense' })).toBe(11);
  expect(act.renameCategory(records, { id: makan, name: 'transport' })).toBe(false);
  expect(act.renameCategory(records, { id: makan, name: 'Jajan' })).toBe(true);
  expect(act.countCategoryUse(records, { id: makan })).toEqual({ transactions: 2, recurring: 0 });
  expect(() => act.deleteCategory(structuredClone(records), { id: makan })).toThrow();
  act.deleteCategory(records, { id: makan, moveTo: category('Belanja') });
  expect(act.home(records, { month: '2026-12', today: '2026-12-31' }).totals).toMatchObject([
    { name: 'Belanja', total: 35_000 },
  ]);
});

test('budgets show up without spending, and zero removes them', () => {
  const id = category('Tagihan');
  const totals = () => act.home(records, { month: '2027-01', today: '2026-12-31' }).totals;
  act.saveBudgets(records, [{ id, budget: 500_000 }]);
  expect(totals()).toMatchObject([{ name: 'Tagihan', total: 0, budget: 500_000 }]);
  act.saveBudgets(records, [{ id, budget: 0 }]);
  expect(totals()).toEqual([]);
});

test('repeats catch up on missed months once', () => {
  const values = { amount: 1_000, categoryId: category('Tagihan'), date: '2026-12-31', note: 'Kos' };
  act.saveRecurring(records, { values, today: '2026-12-31' });
  for (let i = 0; i < 2; i++) act.stats(records, { lastMonth: '2027-03', today: '2027-03-31' });
  const { items } = act.history(records, { today: '2027-03-31', text: 'kos' });
  expect(items.map((t) => t.date)).toEqual(['2027-03-31', '2027-02-28', '2027-01-31', '2026-12-31']);
  const [rule] = act.listRecurring(records);
  expect(rule).toMatchObject({ nextDate: '2027-04-30', day: 31, category: 'Tagihan' });
  act.deleteRecurring(records, { id: rule.id });
  expect(records.recurring).toEqual([]);
  expect(records.transactions).toHaveLength(7);
});

test('a backup from the offline app can be imported, and a broken one changes nothing', () => {
  const offline = parseBackup(
    JSON.stringify({
      app: 'dompehku',
      version: 1,
      categories: [
        { id: 1, name: 'Makan', type: 'expense', budget: 900 },
        { id: 8, name: 'Gaji', type: 'income' },
      ],
      transactions: [{ id: 3, amount: 10, categoryId: 8, date: '2026-10-01', note: 'x' }],
      recurring: [{ id: 1, amount: 5, categoryId: 1, note: '', day: 31, nextDate: '2027-01-31' }],
    }),
  );
  act.restoreBackup(records, offline);
  expect(act.createBackup(records)).toEqual(offline);
  expect(parseBackup(JSON.stringify(act.createBackup(records)))).toEqual(offline);
  const broken = { ...offline, transactions: [{ ...offline.transactions[0], categoryId: 99 }] };
  expect(() => act.restoreBackup(records, broken)).toThrow();
  expect(act.createBackup(records)).toEqual(offline);
});
