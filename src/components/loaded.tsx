import { ActivityIndicator, View } from 'react-native';

import { Button } from '@/components/button';
import { Text } from '@/components/text';
import type { ApiState } from '@/hooks/use-api';
import colors from '@/lib/colors';

type Props<T> = { state: ApiState<T>; children: (data: T) => React.ReactNode };

/** Shows data from useApi once it is there, and until then a spinner or what went wrong. */
export function Loaded<T>({ state: { data, error, stale, reload }, children }: Props<T>) {
  // Old numbers under a new month's name would be wrong, so after an error they are hidden.
  if (error && (data === undefined || stale)) return <LoadError message={error} onRetry={reload} />;
  if (data === undefined) {
    return (
      <View className="flex-1 items-center justify-center">
        <ActivityIndicator size="large" color={colors.gain.DEFAULT} accessibilityLabel="Memuat" />
      </View>
    );
  }
  return (
    <View className="flex-1" style={{ opacity: stale ? 0.5 : 1 }}>
      {error && (
        <Text accessibilityRole="alert" className="bg-loss-soft px-4 py-3 text-sm text-loss">
          Data ini mungkin belum terbaru. {error}
        </Text>
      )}
      {children(data)}
    </View>
  );
}

export function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <View className="flex-1 items-center justify-center gap-4 p-6">
      <Text accessibilityRole="alert" className="text-center text-base text-muted">
        {message}
      </Text>
      <Button title="Coba lagi" variant="secondary" onPress={onRetry} />
    </View>
  );
}
