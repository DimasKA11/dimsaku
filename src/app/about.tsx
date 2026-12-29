import Constants from 'expo-constants';
import { ScrollView, View } from 'react-native';

import { Logo } from '@/components/logo';
import { Panel } from '@/components/panel';
import { Text } from '@/components/text';
import { page } from '@/lib/page';

const STACK = [
  ['React Native Web', 'Kerangka aplikasi'],
  ['Expo Router', 'Navigasi dan API'],
  ['TypeScript', 'Bahasa pemrograman'],
  ['PostgreSQL di Neon', 'Database online'],
  ['Drizzle ORM', 'Membaca dan menulis database'],
  ['Better Auth', 'Login dan sesi'],
  ['React Hook Form, Zod', 'Form dan pemeriksaan isinya'],
  ['NativeWind', 'Gaya tampilan'],
  ['Reanimated, SVG', 'Animasi dan gambar'],
];

/** Screen "Tentang": who made the app and what it is built with. */
export default function AboutScreen() {
  return (
    <ScrollView contentContainerStyle={page}>
      <Panel className="items-center gap-1 py-6">
        <Logo size={96} />
        <Text className="pt-2 text-3xl font-heavy text-ink">Dimsaku</Text>
        <Text className="text-muted">Versi {Constants.expoConfig?.version}</Text>
      </Panel>
      <Panel className="gap-1">
        <Text className="text-muted">Dibuat oleh</Text>
        <Text className="text-xl font-heavy text-ink">Dimas Kartiko Aji</Text>
      </Panel>
      <Panel className="gap-1">
        <Text className="font-heavy text-ink">Data kamu</Text>
        <Text className="text-base text-muted">
          Catatanmu disimpan di server dan hanya bisa dibuka lewat akunmu. Karena itu isinya sama di semua
          perangkat.
        </Text>
      </Panel>
      <Panel className="gap-3">
        <Text className="font-heavy text-ink">Dibuat dengan</Text>
        {STACK.map(([name, purpose]) => (
          <View key={name} className="border-t border-line pt-3">
            <Text className="font-strong text-ink">{name}</Text>
            <Text className="text-sm text-muted">{purpose}</Text>
          </View>
        ))}
      </Panel>
    </ScrollView>
  );
}
