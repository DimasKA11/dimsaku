import { useRef, useState } from 'react';

import { tell } from '@/lib/dialog';

/**
 * Runs something a button does on the server, one at a time, and shows a message when it fails.
 * Return true from the action when it closes the screen. The button then stays off, so a late
 * second tap cannot save twice.
 *
 *   const { busy, run } = useAction('Anggaran gagal disimpan');
 */
export function useAction(failed: string) {
  const [busy, setBusy] = useState(false);
  // A ref, because a fast double tap lands before a disabled button can render.
  const running = useRef(false);

  const run = async (action: () => Promise<unknown>) => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    let closed: unknown = false;
    try {
      closed = await action();
    } catch (error) {
      tell(failed, (error as Error).message);
    }
    if (closed === true) return;
    running.current = false;
    setBusy(false);
  };
  return { busy, run };
}
