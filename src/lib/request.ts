import type { z } from 'zod';

import { authClient } from '@/lib/auth-client';
import type { Actions } from '@/server/actions';

export type Answer<Name extends keyof Actions> = Awaited<ReturnType<Actions[Name]['run']>>;

const TIMEOUT_MS = 30_000;

/**
 * Asks the server for something. All actions and what they accept are in src/server/actions.ts.
 * Throws an Error with a message that can be shown to the user. Screens use api() instead.
 */
export async function request<Name extends keyof Actions>(
  action: Name,
  input: z.input<Actions[Name]['input']>,
): Promise<Answer<Name>> {
  let status: number;
  let body: { result: Answer<Name>; error?: string };
  try {
    const response = await fetch('/api/data', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action, input }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    status = response.status;
    body = await response.json();
  } catch {
    throw new Error('Server tidak bisa dihubungi. Cek internet, lalu coba lagi.');
  }
  // The session ended, so check it again. The layout then shows the login screen.
  if (status === 401) authClient.$store.notify('$sessionSignal');
  if (body.error) throw new Error(body.error);
  return body.result;
}
