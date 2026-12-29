import type { z } from 'zod';

import { recordActions, type Records } from '@/lib/records';
import { request, type Answer } from '@/lib/request';
import { withRecords } from '@/lib/vault';
import type { Actions } from '@/server/actions';

type RecordActions = typeof recordActions;
type Name = keyof RecordActions | keyof Actions;

type Input<N extends Name> = N extends keyof RecordActions
  ? Parameters<RecordActions[N]> extends [Records, infer I]
    ? I
    : Record<string, never>
  : N extends keyof Actions
    ? z.input<Actions[N]['input']>
    : never;

/** What an action answers with, for example Result<'home'>. */
export type Result<N extends Name> = N extends keyof RecordActions
  ? ReturnType<RecordActions[N]>
  : N extends keyof Actions
    ? Answer<N>
    : never;

/**
 * The only way for a screen to get or change data.
 * Money actions are in src/lib/records.ts and run on this device. Account actions are in
 * src/server/actions.ts and run on the server.
 * Throws an Error with a message that can be shown to the user.
 *
 *   const categories = await api('listCategories', {});
 */
export async function api<N extends Name>(action: N, input: Input<N>): Promise<Result<N>> {
  const result = Object.hasOwn(recordActions, action)
    ? withRecords((records) =>
        (recordActions[action as keyof RecordActions] as (records: Records, input: unknown) => unknown)(
          records,
          input,
        ),
      )
    : request(action as keyof Actions, input as never);
  return result as Promise<Result<N>>;
}
