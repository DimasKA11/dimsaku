import { View } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { Text } from '@/components/text';
import colors from '@/lib/colors';

const icons: Record<string, IconName | undefined> = {
  Makan: 'food',
  Transport: 'transport',
  Belanja: 'shopping',
  Tagihan: 'bill',
  Kesehatan: 'health',
  Hiburan: 'movie',
  Lainnya: 'other',
  Gaji: 'work',
  Bonus: 'gift',
};
const tints = [
  'bg-emerald-500/20',
  'bg-sky-500/20',
  'bg-amber-500/20',
  'bg-rose-500/20',
  'bg-violet-500/20',
  'bg-teal-500/20',
];

/** Categories the user added have no icon, so they show their first letter. */
export function CategoryIcon({ id, name }: { id: number; name: string }) {
  const icon = icons[name];
  return (
    <View
      aria-hidden
      className={`h-11 w-11 items-center justify-center rounded-xl ${tints[id % tints.length]}`}>
      {icon ? (
        <Icon name={icon} color={colors.ink} />
      ) : (
        <Text className="text-lg font-heavy text-ink">{name.charAt(0).toUpperCase()}</Text>
      )}
    </View>
  );
}
