import { TextInput } from 'react-native';

import colors from '@/lib/colors';

/** The look of every text field. */
export const inputClass = 'rounded-xl border border-line bg-screen p-4 font-strong text-base text-ink';

type Props = {
  label: string;
  value: number;
  onChange: (value: number) => void;
  placeholder?: string;
  autoFocus?: boolean;
  className: string;
};

/** Whole rupiah, shown with thousand separators. Empty is 0. */
export function AmountInput({ label, value, onChange, placeholder = '0', autoFocus, className }: Props) {
  return (
    <TextInput
      accessibilityLabel={label}
      autoFocus={autoFocus}
      className={className}
      keyboardType="number-pad"
      placeholder={placeholder}
      placeholderTextColor={colors.muted}
      value={value ? value.toLocaleString('id-ID') : ''}
      onChangeText={(text) => onChange(Number(text.replace(/\D/g, '').slice(0, 12)))}
    />
  );
}
