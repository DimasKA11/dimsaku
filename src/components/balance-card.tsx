import { useIsFocused } from 'expo-router';
import { View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';

import { Text } from '@/components/text';
import colors from '@/lib/colors';
import { formatRupiah } from '@/lib/format';

const CHART_HEIGHT = 88;
/** Room above and below the line, so the line and its dot are never cut off. */
const CHART_PADDING = 10;

const pulse = {
  from: { opacity: 0.6, transform: [{ scale: 1 }] },
  to: { opacity: 0, transform: [{ scale: 3 }] },
};

type Props = {
  balance: number;
  /** The balance at the end of each day, oldest first. At least two days. */
  history: number[];
};

/** The balance, how much it changed, and its line, like a price chart in a crypto app. */
export function BalanceCard({ balance, history }: Props) {
  const change = history[history.length - 1] - history[0];
  const color = change < 0 ? colors.loss : colors.gain;

  const min = Math.min(...history);
  const range = Math.max(...history) - min;
  // Without any change the line runs through the middle.
  const y = (value: number) =>
    CHART_PADDING + (range ? 1 - (value - min) / range : 0.5) * (CHART_HEIGHT - 2 * CHART_PADDING);
  const line = history.map((value, i) => `${(i / (history.length - 1)) * 100} ${y(value)}`).join(' L');

  return (
    <View className="overflow-hidden rounded-2xl border border-line bg-card">
      <View className="gap-1 p-5 pb-2">
        <Text className="text-muted">Saldo</Text>
        <Text className="font-heavy text-4xl text-ink" numberOfLines={1} adjustsFontSizeToFit>
          {formatRupiah(balance)}
        </Text>
        <Text className="text-sm text-muted">
          {change === 0 ? (
            'Tidak berubah'
          ) : (
            <Text className={`font-strong text-sm ${change < 0 ? 'text-loss' : 'text-gain'}`}>
              {change < 0 ? '▼ Turun' : '▲ Naik'} {formatRupiah(Math.abs(change))}
            </Text>
          )}{' '}
          dalam {history.length - 1} hari
        </Text>
      </View>
      <View
        className="mr-5"
        style={{ height: CHART_HEIGHT }}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants">
        <Svg width="100%" height="100%" viewBox={`0 0 100 ${CHART_HEIGHT}`} preserveAspectRatio="none">
          <Defs>
            <LinearGradient id="balance" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={color.mark} stopOpacity={0.45} />
              <Stop offset="1" stopColor={color.mark} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Path d={`M${line} L100 ${CHART_HEIGHT} L0 ${CHART_HEIGHT} Z`} fill="url(#balance)" />
          {/* The drawing is stretched to the card's width, but the line keeps its thickness. */}
          <Path
            d={`M${line}`}
            fill="none"
            stroke={color.DEFAULT}
            strokeWidth={2}
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        </Svg>
        <LiveDot top={y(history[history.length - 1])} color={color.DEFAULT} />
      </View>
    </View>
  );
}

/** Marks today at the end of the line. */
function LiveDot({ top, color }: { top: number; color: string }) {
  // This screen stays mounted under the others, so it must not keep moving there.
  const focused = useIsFocused();
  const reducedMotion = useReducedMotion();
  const dot = { position: 'absolute', width: 8, height: 8, borderRadius: 4, backgroundColor: color } as const;
  return (
    <View style={{ position: 'absolute', right: -4, top: top - 4, width: 8, height: 8 }}>
      {!reducedMotion && (
        <Animated.View
          style={{
            ...dot,
            animationName: pulse,
            animationDuration: '1.8s',
            animationTimingFunction: 'ease-out',
            animationIterationCount: 'infinite',
            animationPlayState: focused ? 'running' : 'paused',
          }}
        />
      )}
      <View style={dot} />
    </View>
  );
}
