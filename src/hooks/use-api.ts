import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { AppState } from 'react-native';

export type ApiState<T> = {
  data?: T;
  /** Why the last attempt failed. */
  error?: string;
  /** The data still belongs to an earlier question, such as the previous month. */
  stale: boolean;
  reload: () => void;
};

/**
 * Loads a screen's data each time the screen shows, and each time the app comes back to the front.
 * Pass the result to <Loaded>, which shows the waiting and error states.
 *
 * Wrap `load` in useCallback and list what it depends on. It runs again when one of those changes:
 *
 *   const state = useApi(useCallback(() => api('stats', { lastMonth, today: today() }), [lastMonth]));
 */
export function useApi<T>(load: () => Promise<T>): ApiState<T> {
  const [state, setState] = useState<{ data?: T; error?: string; from?: () => Promise<T> }>({});
  const [attempt, setAttempt] = useState(0);

  useFocusEffect(
    useCallback(() => {
      // An answer that arrives after the question changed is ignored.
      let active = true;
      const refresh = () =>
        load().then(
          (data) => active && setState({ data, from: load }),
          (error: Error) => active && setState((old) => ({ ...old, error: error.message })),
        );
      refresh();
      // The app can stay open for days, so coming back to it also counts.
      const subscription = AppState.addEventListener('change', (next) => {
        if (next === 'active') refresh();
      });
      return () => {
        active = false;
        subscription.remove();
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps -- a new attempt loads again
    }, [load, attempt]),
  );

  return {
    data: state.data,
    error: state.error,
    stale: state.from !== load,
    reload: useCallback(() => setAttempt((n) => n + 1), []),
  };
}
