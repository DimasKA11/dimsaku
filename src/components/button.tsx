import { useState } from 'react';
import { Pressable } from 'react-native';
import Animated from 'react-native-reanimated';

import { Text } from '@/components/text';

const styles = {
  primary: ['border-gain bg-gain', 'text-screen'],
  secondary: ['border-line bg-card', 'text-ink'],
  danger: ['border-loss-soft bg-loss-soft', 'text-loss'],
} as const;

type Props = {
  title: string;
  onPress: () => void;
  variant?: keyof typeof styles;
  disabled?: boolean;
};

/** Shrinks a little while pressed. */
export function Button({ title, onPress, variant = 'primary', disabled }: Props) {
  const [box, text] = styles[variant];
  const [pressed, setPressed] = useState(false);
  return (
    <Animated.View
      style={{
        transform: [{ scale: pressed ? 0.97 : 1 }],
        transitionProperty: 'transform',
        transitionDuration: '120ms',
      }}>
      <Pressable
        accessibilityRole="button"
        disabled={disabled}
        onPress={onPress}
        onPressIn={() => setPressed(true)}
        onPressOut={() => setPressed(false)}
        className={`items-center rounded-xl border px-4 py-3.5 active:opacity-80 disabled:opacity-50 ${box}`}>
        <Text className={`font-heavy text-lg ${text}`}>{title}</Text>
      </Pressable>
    </Animated.View>
  );
}
