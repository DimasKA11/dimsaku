import { View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';

import colors from '@/lib/colors';

/** The logo, the same two shapes as assets/logo.svg. Decoration only. */
export function Logo({ size }: { size: number }) {
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Defs>
          <LinearGradient id="logo" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={colors.gain.DEFAULT} />
            <Stop offset="1" stopColor={colors.gain.mark} />
          </LinearGradient>
        </Defs>
        <Path d="M6 10 L32 32 L54 32 L33 86 L6 60 Z" fill="url(#logo)" />
        <Path d="M63 32 L68 32 L94 10 L94 60 L66 88 L41 88 Z" fill="url(#logo)" />
      </Svg>
    </View>
  );
}
