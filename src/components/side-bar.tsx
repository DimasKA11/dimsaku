import { router } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { Pressable, View } from 'react-native';

import { Button } from '@/components/button';
import { Logo } from '@/components/logo';
import { Text } from '@/components/text';
import colors from '@/lib/colors';

/** The menu on the left of a wide screen. On a phone TabBar shows the same tabs at the bottom. */
export function SideBar({ state, descriptors, navigateToTab }: BottomTabBarProps) {
  return (
    <View className="w-60 gap-6 border-r border-line bg-card p-4">
      <View className="flex-row items-center gap-3 px-2 pt-2">
        <Logo size={32} />
        <Text className="font-heavy text-xl text-ink">Dimsaku</Text>
      </View>
      <Button title="+ Catat transaksi" onPress={() => router.navigate('/transaction')} />
      <View accessibilityRole="tablist" aria-orientation="vertical" className="gap-1">
        {state.routes.map((route, index) => {
          const { title, tabBarIcon } = descriptors[route.key].options;
          const active = index === state.index;
          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              aria-selected={active}
              onPress={() => navigateToTab(route.key)}
              className={`flex-row items-center gap-3 rounded-xl px-3 py-3 hover:bg-wash active:opacity-60 ${active ? 'bg-gain-soft' : ''}`}>
              {tabBarIcon?.({
                focused: active,
                color: active ? colors.gain.DEFAULT : colors.muted,
                size: 26,
              })}
              <Text className={active ? 'font-heavy text-gain' : 'text-muted'}>{title}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
