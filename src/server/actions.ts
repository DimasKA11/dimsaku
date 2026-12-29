import { z } from 'zod';

import { accountInput } from '@/lib/rules';

import * as accounts from './accounts';
import * as vaults from './vaults';

/**
 * Everything the app can ask the server for. The app sends { action, input } to /api/data.
 * The money itself is not here: the server only stores it locked. See src/lib/records.ts for that.
 *
 * To add one: write the query, then add a line here with what input it accepts.
 * `userId` comes from the login session, never from the request.
 */

const none = z.object({});
const version = z.uuid();
const keys = z.string().min(1).max(2_000);
/** Vercel refuses requests over 4.5 MB. */
const data = z.string().min(1).max(4_000_000, 'Catatan terlalu besar untuk disimpan');

const action = <Input extends z.ZodType, Output>(
  input: Input,
  run: (userId: string, input: z.output<Input>) => Promise<Output>,
  ownerOnly = false,
) => ({ input, run, ownerOnly });

export const actions = {
  // Locked records
  getVault: action(z.object({ known: version.optional() }), (userId, { known }) =>
    vaults.getVault(userId, known),
  ),
  saveVault: action(z.object({ version, data }), (userId, { version, data }) =>
    vaults.saveVault(userId, version, data),
  ),
  saveKeys: action(z.object({ version, keys }), (userId, { version, keys }) =>
    vaults.saveKeys(userId, version, keys),
  ),
  getOldRecords: action(none, (userId) => vaults.getOldRecords(userId)),
  createVault: action(
    z.object({ userId: z.string(), keys, data }),
    // Signing in as someone else in another tab changes the session, and this would lock the wrong account.
    async (userId, input) =>
      input.userId === userId ? vaults.createVault(userId, input.keys, input.data) : null,
  ),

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
