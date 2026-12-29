import { Switch } from 'react-native';

import colors from '@/lib/colors';

type Props = { label: string; value: boolean; onChange: (on: boolean) => void };

/** An on/off switch. The label is only read aloud, so show your own text next to it. */
export function Toggle({ label, value, onChange }: Props) {
  return (
    <Switch
      accessibilityLabel={label}
      value={value}
      onValueChange={onChange}
      trackColor={{ true: colors.gain.DEFAULT, false: colors.idle }}
      thumbColor="#ffffff"
      // Only the browser has this one. Without it the button turns teal when on. React Native has no type for it.
      {...{ activeThumbColor: '#ffffff' }}
    />
  );
}
