import { Pressable, View } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { Text } from '@/components/text';
import colors from '@/lib/colors';
import { formatMonth, shiftMonth } from '@/lib/format';

type Props = {
  /** YYYY-MM */
  month: string;
  onChange: (month: string) => void;
};

/** The month's name between a previous and a next button. */
export function MonthSwitcher({ month, onChange }: Props) {
  return (
    <View className="flex-row items-center justify-between">
      <MonthButton label="Bulan sebelumnya" icon="left" onPress={() => onChange(shiftMonth(month, -1))} />
      <Text className="text-lg font-heavy text-ink">{formatMonth(month)}</Text>
      <MonthButton label="Bulan berikutnya" icon="right" onPress={() => onChange(shiftMonth(month, 1))} />
    </View>
  );
}

function MonthButton({ label, icon, onPress }: { label: string; icon: IconName; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      className="h-12 w-12 items-center justify-center rounded-xl border border-line bg-screen active:opacity-60">
      <Icon name={icon} color={colors.gain.DEFAULT} />
    </Pressable>
  );
}
