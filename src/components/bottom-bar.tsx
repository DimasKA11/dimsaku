import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { centered } from '@/lib/page';

/** Keeps a screen's main action in reach without covering the content. */
export function BottomBar({ children }: { children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View className="border-t border-line bg-card pt-3" style={{ paddingBottom: insets.bottom + 12 }}>
      <View className="px-4" style={centered}>
        {children}
      </View>
    </View>
  );
}
