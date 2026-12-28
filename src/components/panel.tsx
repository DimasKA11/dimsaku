import { View } from 'react-native';

/** A card with a thin border. */
export function Panel({ className = '', children }: { className?: string; children: React.ReactNode }) {
  return <View className={`rounded-2xl border border-line bg-card p-4 ${className}`}>{children}</View>;
}
