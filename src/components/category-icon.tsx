import { View } from 'react-native';

import { Text } from '@/components/text';

const emojis: Record<string, string | undefined> = {
  Makan: '🍜',
  Transport: '🛵',
  Belanja: '🛍️',
  Tagihan: '🧾',
  Kesehatan: '💊',
  Hiburan: '🎬',
  Lainnya: '📦',
  Gaji: '💼',
  Bonus: '🎁',
};
const colors = [
  'bg-emerald-500/20',
  'bg-sky-500/20',
  'bg-amber-500/20',
  'bg-rose-500/20',
  'bg-violet-500/20',
  'bg-teal-500/20',
];

/** Categories the user added have no emoji, so they show their first letter. */
export function CategoryIcon({ id, name }: { id: number; name: string }) {
  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      className={`h-11 w-11 items-center justify-center rounded-xl ${colors[id % colors.length]}`}>
      <Text className="text-lg font-heavy text-ink">{emojis[name] ?? name.charAt(0).toUpperCase()}</Text>
    </View>
  );
}
