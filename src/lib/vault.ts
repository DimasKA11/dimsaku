import { createKeys, decrypt, encrypt, openWithCode, openWithPassphrase, type Keys } from '@/lib/crypto';
import { newRecords, type Records } from '@/lib/records';
import { request } from '@/lib/request';

/**
 * The money data of the signed-in account, unlocked in memory.
 *
 * The server keeps all records as one locked text, the vault. Reading asks whether the server has a
 * newer one. Saving sends the whole text back.
 *
 * shortcut: every save sends all records, about 125 bytes per transaction. Fine up to the 4 MB limit
 * (roughly 30,000 transactions). Split it per year before anyone gets there.
 */
type Vault = { version: string; key: CryptoKey; text: string };
let open: Vault | undefined;

const TRIES = 5;

/** Runs something on the records, and saves them if it changed anything. */
export async function withRecords<T>(run: (records: Records) => T): Promise<T> {
  for (let i = 0; i < TRIES; i++) {
    const vault = await latest();
    const records: Records = JSON.parse(vault.text);
    const result = run(records);
    const text = JSON.stringify(records);
    if (text === vault.text) return result;
    const data = await encrypt(vault.key, text);
    const version = await request('saveVault', { version: vault.version, data });
    if (version) {
      open = { ...vault, version, text };
      return result;
    }
    // Another device saved first. Run it again on the new records, so nothing gets lost.
  }
  throw new Error('Catatan sedang diubah di perangkat lain. Coba lagi.');
}

async function latest() {
  const vault = open;
  if (!vault) throw new Error('Kata kunci data belum dimasukkan');
  const stored = await request('getVault', { known: vault.version });
  if (!stored) throw new Error('Catatan tidak ditemukan. Muat ulang halaman ini.');
  // Not newer, so what is in memory is still right.
  if (stored.data === null) return vault;
  const newer = { ...vault, version: stored.version, text: await read(vault.key, stored.data) };
  open = newer;
  return newer;
}

const read = (key: CryptoKey, data: string) =>
  decrypt(key, data).catch(() => {
    throw new Error('Catatan tidak bisa dibuka. Muat ulang halaman ini.');
  });

// ---------- Opening ----------

/** Opens the vault if this device still has the key. Otherwise says what to ask the user. */
export async function findVault(userId: string): Promise<'new' | 'locked' | 'open'> {
  open = undefined;
  const stored = await request('getVault', {});
  if (!stored) return 'new';
  const key = await keyStore('readonly', (store) => store.get(userId)).catch(() => undefined);
  if (!key) return 'locked';
  try {
    open = { key, version: stored.version, text: await decrypt(key, stored.data!) };
    return 'open';
  } catch {
    return 'locked';
  }
}

/** Locks the records of an account for the first time, including those from before there was a lock. */
export async function createVault(userId: string, passphrase: string, code: string) {
  const { keys, key } = await createKeys(passphrase, code);
  const text = JSON.stringify((await request('getOldRecords', {})) ?? newRecords());
  const data = await encrypt(key, text);
  // The server deletes the readable records after this, so first make sure the locked ones open.
  if ((await decrypt(await openWithPassphrase(keys, passphrase), data)) !== text)
    throw new Error('Catatan gagal dikunci. Belum ada yang berubah.');
  const version = await request('createVault', { userId, keys: JSON.stringify(keys), data });
  if (!version) throw new Error('Akun ini sudah punya kata kunci. Muat ulang halaman ini.');
  open = { version, key, text };
  await remember(userId, key);
}

export async function unlock(userId: string, passphrase: string) {
  const { version, keys, data } = await stored();
  const key = await openWithPassphrase(keys, passphrase).catch(() => {
    throw new Error('Kata kunci salah');
  });
  open = { version, key, text: await read(key, data) };
  await remember(userId, key);
}

export async function recover(userId: string, code: string, newPassphrase: string) {
  const { version, keys, data } = await stored();
  const opened = await openWithCode(keys, code, newPassphrase).catch(() => {
    throw new Error('Kode cadangan salah');
  });
  const text = await read(opened.key, data);
  if (!(await request('saveKeys', { version, keys: JSON.stringify(opened.keys) })))
    throw new Error('Catatan sedang diubah di perangkat lain. Coba lagi.');
  open = { version, key: opened.key, text };
  await remember(userId, opened.key);
}

async function stored() {
  const vault = await request('getVault', {});
  if (!vault) throw new Error('Catatan tidak ditemukan. Muat ulang halaman ini.');
  return { version: vault.version, keys: JSON.parse(vault.keys) as Keys, data: vault.data! };
}

// ---------- The key on this device ----------

/** Keeps the key, so the passphrase is needed once per device. If the browser refuses, it asks again. */
const remember = (userId: string, key: CryptoKey) =>
  keyStore('readwrite', (store) => store.put(key, userId)).catch(() => {});

/** Closes the vault and removes every key from this device. */
export function forgetKeys() {
  open = undefined;
  return keyStore('readwrite', (store) => store.clear()).catch(() => {});
}

/** IndexedDB, because it is the only browser storage that can hold a key without exposing it. */
function keyStore<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    const opening = indexedDB.open('dimsaku', 1);
    opening.onupgradeneeded = () => opening.result.createObjectStore('keys');
    opening.onerror = () => reject(opening.error);
    opening.onsuccess = () => {
      const database = opening.result;
      const transaction = database.transaction('keys', mode);
      const asked = run(transaction.objectStore('keys'));
      transaction.oncomplete = () => {
        database.close();
        resolve(asked.result);
      };
      transaction.onabort = () => reject(transaction.error);
    };
  });
}
