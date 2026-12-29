import { authClient } from '@/lib/auth-client';
import { forgetKeys } from '@/lib/vault';

/** Signs out, and locks the records on this device. */
export async function signOut() {
  const { error } = await authClient.signOut();
  if (error) throw new Error('Cek internet, lalu coba lagi.');
  await forgetKeys();
}
