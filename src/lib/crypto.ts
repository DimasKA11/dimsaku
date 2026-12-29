/**
 * Locks and unlocks the money data on the user's device, with the browser's own Web Crypto.
 *
 * A random data key locks the records. That key is itself locked twice: once with the passphrase and
 * once with the recovery code. The server stores all three locked texts and none of the secrets.
 */

/** A secret can be guessed on a stolen copy of the database, so each guess is made slow (OWASP 2023). */
const ROUNDS = 600_000;
const IV_LENGTH = 12;

type Bytes = Uint8Array<ArrayBuffer>;
type LockedKey = { salt: string; key: string };
/** The data key, locked in two ways. */
export type Keys = { passphrase: LockedKey; recovery: LockedKey };

const random = (length: number) => crypto.getRandomValues(new Uint8Array(length));

function toBase64(bytes: Bytes) {
  let text = '';
  for (const byte of bytes) text += String.fromCharCode(byte);
  return btoa(text);
}
const fromBase64 = (text: string): Bytes => Uint8Array.from(atob(text), (char) => char.charCodeAt(0));

async function seal(key: CryptoKey, bytes: Bytes) {
  const iv = random(IV_LENGTH);
  const locked = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes));
  const all = new Uint8Array(IV_LENGTH + locked.length);
  all.set(iv);
  all.set(locked, IV_LENGTH);
  return toBase64(all);
}

/** Throws when the key is wrong or the text was changed. */
async function unseal(key: CryptoKey, text: string): Promise<Bytes> {
  const all = fromBase64(text);
  const iv = all.slice(0, IV_LENGTH);
  return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, all.slice(IV_LENGTH)));
}

export const encrypt = (key: CryptoKey, text: string) => seal(key, new TextEncoder().encode(text) as Bytes);
export const decrypt = async (key: CryptoKey, text: string) =>
  new TextDecoder().decode(await unseal(key, text));

/** Turns a passphrase or recovery code into a key. */
async function stretch(secret: string, salt: Bytes) {
  const bytes = new TextEncoder().encode(secret.normalize('NFKC')) as Bytes;
  const base = await crypto.subtle.importKey('raw', bytes, 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ROUNDS },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

async function lockKey(dataKey: Bytes, secret: string): Promise<LockedKey> {
  const salt = random(16);
  return { salt: toBase64(salt), key: await seal(await stretch(secret, salt), dataKey) };
}

const unlockKey = async ({ salt, key }: LockedKey, secret: string) =>
  unseal(await stretch(secret, fromBase64(salt)), key);

/** The key as the browser keeps it: usable, but it cannot be read back out. */
const usable = (dataKey: Bytes) =>
  crypto.subtle.importKey('raw', dataKey, 'AES-GCM', false, ['encrypt', 'decrypt']);

/** No I, L, O or U, because those are easy to misread. */
const LETTERS = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

/** 25 random letters in groups of five, too many to ever guess. */
export const newRecoveryCode = () =>
  Array.from(random(25), (byte, i) => (i && i % 5 === 0 ? '-' : '') + LETTERS[byte % 32]).join('');

/** Accepts the code in small letters, without dashes, and with the usual misreadings. */
const cleanCode = (code: string) =>
  code
    .toUpperCase()
    .replaceAll('O', '0')
    .replace(/[IL]/g, '1')
    .replace(/[^0-9A-Z]/g, '');

/** Makes the keys of a new account. */
export async function createKeys(passphrase: string, code: string) {
  const dataKey = random(32);
  const keys: Keys = {
    passphrase: await lockKey(dataKey, passphrase),
    recovery: await lockKey(dataKey, cleanCode(code)),
  };
  return { keys, key: await usable(dataKey) };
}

/** Throws when the passphrase is wrong. */
export const openWithPassphrase = async (keys: Keys, passphrase: string) =>
  usable(await unlockKey(keys.passphrase, passphrase));

/** Opens with the recovery code and sets a new passphrase. Throws when the code is wrong. */
export async function openWithCode(keys: Keys, code: string, newPassphrase: string) {
  const dataKey = await unlockKey(keys.recovery, cleanCode(code));
  return {
    keys: { ...keys, passphrase: await lockKey(dataKey, newPassphrase) },
    key: await usable(dataKey),
  };
}
