import { Tabs } from 'expo-router';

import { Icon } from '@/components/icon';
import { SideBar } from '@/components/side-bar';
import { TabBar } from '@/components/tab-bar';
import { useWide } from '@/hooks/use-wide';
import colors from '@/lib/colors';
import { headerOptions } from '@/lib/header';

/**
 * The four tabs, in this order: at the bottom on a phone, on the left on a PC. `name` is the file name in this folder.
 * To add a tab: create the file, then add a Tabs.Screen here with a title and an icon.
 */
export default function TabsLayout() {
  const wide = useWide();
  return (
    <Tabs
      tabBar={(props) => (wide ? <SideBar {...props} /> : <TabBar {...props} />)}
      screenOptions={{
        ...headerOptions,
        headerTitleAlign: wide ? 'center' : 'left',
        tabBarPosition: wide ? 'left' : 'bottom',
        sceneStyle: { backgroundColor: colors.screen },
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: 'Beranda',
          headerTitle: wide ? 'Beranda' : 'Dimsaku',
          tabBarIcon: ({ color }) => <Icon name="home" color={color} size={26} />,
        }}
      />
      <Tabs.Screen
        name="history"
        options={{
          title: 'Histori',
          tabBarIcon: ({ color }) => <Icon name="history" color={color} size={26} />,
        }}
      />
      <Tabs.Screen
        name="stats"
        options={{
          title: 'Grafik',
          tabBarIcon: ({ color }) => <Icon name="chart" color={color} size={26} />,
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: 'Pengaturan',
          tabBarIcon: ({ color }) => <Icon name="settings" color={color} size={26} />,
        }}
      />
    </Tabs>
  );
}
