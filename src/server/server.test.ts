import type { PGlite } from '@electric-sql/pglite';
import { eq } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { newRecoveryCode } from '@/lib/crypto';
import { recordActions, type Records } from '@/lib/records';
import { request } from '@/lib/request';
import * as device from '@/lib/vault';

import { runAction } from './actions';
import { auth } from './auth';
import { db } from './db';
import { categories, recurring, session, transactions, user, vault } from './schema';
import * as vaults from './vaults';

// These run on PGlite, a real Postgres, so the SQL is the same as online.

const ANI = 'ani';
const BUDI = 'budi';
const PASSPHRASE = 'kuda baterai staples benar';

/** Who is signed in. The device code talks to the real server code through this. */
let signedIn = ANI;
let beforeSave: (() => Promise<unknown>) | undefined;
jest.mock('@/lib/request', () => ({ request: jest.fn() }));
jest.mocked(request).mockImplementation(async (action, input) => {
  const first = action === 'saveVault' ? beforeSave : undefined;
  if (first) {
    beforeSave = undefined;
    await first();
  }
  const response = await runAction(signedIn, JSON.parse(JSON.stringify({ action, input })));
  const body = await response.json();
  if (body.error) throw new Error(body.error);
  return body.result;
});

beforeAll(() => migrate(db as never, { migrationsFolder: 'src/server/migrations' }));
// Without this the test run keeps waiting for the open database.
afterAll(() => (db as unknown as { $client: PGlite }).$client.close());
beforeEach(async () => {
  signedIn = ANI;
  await db.delete(user);
  for (const id of [ANI, BUDI]) await db.insert(user).values({ id, name: id, email: `${id}@example.com` });
});

const send = async (body: unknown) => {
  const response = await runAction(signedIn, body);
  return { status: response.status, ...(await response.json()) };
};
const values = { amount: 77_123, categoryId: 1, date: '2026-12-01', note: 'Rahasia bakso' };
const save = (note = values.note) =>
  device.withRecords((records) => recordActions.saveTransaction(records, { values: { ...values, note } }));
const notes = () => device.withRecords((records: Records) => records.transactions.map((t) => t.note).sort());

describe('locked records', () => {
  test('the database holds nothing readable, and only the passphrase opens it', async () => {
    const code = newRecoveryCode();
    expect(await device.findVault(ANI)).toBe('new');
    await device.createVault(ANI, PASSPHRASE, code);
    await save();
    const [row] = await db.select().from(vault);
    const everything = JSON.stringify(row) + atob(row.data);
    for (const secret of ['Rahasia', '77123', '77_123', 'Makan', PASSPHRASE, code, code.replaceAll('-', '')])
      expect(everything).not.toContain(secret);
    for (const table of [categories, transactions, recurring])
      expect(await db.select().from(table)).toEqual([]);

    // Node has no IndexedDB, so this is what a new device sees.
    expect(await device.findVault(ANI)).toBe('locked');
    await expect(notes()).rejects.toThrow('belum dimasukkan');
    await expect(device.unlock(ANI, 'kuda baterai staples salah')).rejects.toThrow('Kata kunci salah');
    await expect(notes()).rejects.toThrow('belum dimasukkan');
    await device.unlock(ANI, PASSPHRASE);
    expect(await notes()).toEqual(['Rahasia bakso']);
  });

  test('the recovery code sets a new passphrase and keeps the records', async () => {
    const code = newRecoveryCode();
    expect(code).toMatch(/^([0-9A-HJKMNP-TV-Z]{5}-){4}[0-9A-HJKMNP-TV-Z]{5}$/);
    await device.createVault(ANI, PASSPHRASE, code);
    await save();
    await device.findVault(ANI);
    const passphrase = 'sepeda awan kertas biru';
    await expect(device.recover(ANI, newRecoveryCode(), passphrase)).rejects.toThrow('Kode cadangan salah');
    // Typed in small letters, without dashes, and with an O for a zero.
    await device.recover(ANI, code.toLowerCase().replaceAll('-', ' ').replaceAll('0', 'o'), passphrase);
    expect(await notes()).toEqual(['Rahasia bakso']);
    await expect(device.unlock(ANI, PASSPHRASE)).rejects.toThrow('Kata kunci salah');
    await device.unlock(ANI, passphrase);
    expect(await notes()).toEqual(['Rahasia bakso']);
  });

  test('two devices saving at the same time both keep their change', async () => {
    await device.createVault(ANI, PASSPHRASE, newRecoveryCode());
    beforeSave = () => save('dari HP');
    await save('dari laptop');
    expect(await notes()).toEqual(['dari HP', 'dari laptop']);
    await Promise.all([save('a'), save('b'), save('c')]);
    expect(await notes()).toEqual(['a', 'b', 'c', 'dari HP', 'dari laptop']);
  });

  test('reading saves nothing, and a failed change saves nothing', async () => {
    await device.createVault(ANI, PASSPHRASE, newRecoveryCode());
    const [before] = await db.select().from(vault);
    await notes();
    await expect(
      device.withRecords((records) => {
        recordActions.saveTransaction(records, { values });
        recordActions.saveTransaction(records, { values: { ...values, categoryId: 99 } });
      }),
    ).rejects.toThrow('Kategori tidak ditemukan');
    expect(await db.select().from(vault)).toEqual([before]);
    expect(await notes()).toEqual([]);
  });

  test('readable records from before the lock move in, and only those of this account go', async () => {
    for (const userId of [ANI, BUDI]) {
      const [{ id }] = await db
        .insert(categories)
        .values({ userId, name: 'Warung', type: 'expense', budget: 900 })
        .returning();
      await db
        .insert(transactions)
        .values({ userId, amount: 5, categoryId: id, date: '2026-12-01', note: `lama ${userId}` });
      await db
        .insert(recurring)
        .values({ userId, amount: 6, categoryId: id, day: 31, nextDate: '2027-01-31' });
    }
    const old = await vaults.getOldRecords(ANI);
    expect(old?.transactions).toHaveLength(1);
    await device.createVault(ANI, PASSPHRASE, newRecoveryCode());
    expect(await device.withRecords((records) => records)).toEqual(old);
    expect(await vaults.getOldRecords(ANI)).toBeNull();
    expect((await vaults.getOldRecords(BUDI))?.transactions).toMatchObject([{ note: 'lama budi' }]);
  });
});

describe('accounts', () => {
  test('nothing of one account can be seen or changed by another', async () => {
    await device.createVault(ANI, PASSPHRASE, newRecoveryCode());
    const [ani] = await db.select().from(vault);
    signedIn = BUDI;
    expect(await send({ action: 'getVault' })).toEqual({ status: 200, result: null });
    const { version } = ani;
    expect((await send({ action: 'saveVault', input: { version, data: 'x' } })).result).toBeNull();
    expect((await send({ action: 'saveKeys', input: { version, keys: 'x' } })).result).toBe(false);
    // This device still has Ani's page open, but Budi signed in in another tab.
    await expect(save()).rejects.toThrow();
    await expect(device.createVault(ANI, PASSPHRASE, newRecoveryCode())).rejects.toThrow();
    expect(await db.select().from(vault)).toEqual([ani]);
  });

  test('a vault cannot be made twice, and goes with its account', async () => {
    await device.createVault(ANI, PASSPHRASE, newRecoveryCode());
    await expect(device.createVault(ANI, PASSPHRASE, newRecoveryCode())).rejects.toThrow('sudah punya');
    expect(await db.select().from(vault)).toHaveLength(1);
    await db.delete(user).where(eq(user.id, ANI));
    expect(await db.select().from(vault)).toEqual([]);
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
});

describe('requests', () => {
  test('refuses unknown actions and invalid input', async () => {
    for (const body of [
      null,
      { action: 'hapusSemua' },
      { action: 'toString' },
      { action: 'home', input: { month: '2026-12', today: '2026-12-01' } },
      { action: 'saveVault', input: { version: '1 or 1=1', data: 'x' } },
      { action: 'saveVault', input: { version: crypto.randomUUID(), data: 'x'.repeat(4_000_001) } },
    ])
      expect((await send(body)).status).toBe(400);
  });

  test('hides the details of a server error', async () => {
    const log = jest.spyOn(console, 'error').mockImplementation();
    signedIn = 'tidak-ada';
    const input = { userId: signedIn, keys: 'kunci-rahasia', data: 'isi-rahasia' };
    const answer = await send({ action: 'createVault', input });
    expect(answer).toEqual({ status: 500, error: 'Terjadi kesalahan di server. Coba lagi.' });
    expect(JSON.stringify(log.mock.calls)).not.toContain('rahasia');
    log.mockRestore();
  });
});
