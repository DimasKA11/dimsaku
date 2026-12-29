import { View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';

import colors from '@/lib/colors';

/** The logo, a D made of two blades around a coin. The same shapes as assets/logo.svg. Decoration only. */
export function Logo({ size }: { size: number }) {
  return (
    <View aria-hidden>
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Defs>
          <LinearGradient id="logo" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={colors.gain.DEFAULT} />
            <Stop offset="1" stopColor={colors.gain.mark} />
          </LinearGradient>
        </Defs>
        <Path d="M10 8 L34 26 L34 74 L22 92 L10 92 Z" fill="url(#logo)" />
        <Path
          d="M42 8 L64 8 L92 38 L92 62 L64 92 L32 92 L44 74 L56 74 L72 57 L72 43 L56 26 L42 26 Z"
          fill="url(#logo)"
        />
        <Path d="M53 38 L63 50 L53 62 L43 50 Z" fill="url(#logo)" />
      </Svg>
    </View>
  );
}
