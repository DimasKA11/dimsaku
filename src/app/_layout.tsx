import '@/global.css';

import { SpaceGrotesk_500Medium } from '@expo-google-fonts/space-grotesk/500Medium';
import { SpaceGrotesk_600SemiBold } from '@expo-google-fonts/space-grotesk/600SemiBold';
import { SpaceGrotesk_700Bold } from '@expo-google-fonts/space-grotesk/700Bold';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { Intro } from '@/components/intro';
import { LoadError } from '@/components/loaded';
import { Login } from '@/components/login';
import { VaultGate } from '@/components/vault-gate';
import { useWide } from '@/hooks/use-wide';
import { authClient } from '@/lib/auth-client';
import colors from '@/lib/colors';
import { headerOptions } from '@/lib/header';

/** Keeps the tabs under a screen that was opened by its address, so its back button works. */
export const unstable_settings = { anchor: '(tabs)' };

/**
 * The first thing that runs: load the fonts, play the intro, and ask for a login and the passphrase.
 *
 * Screens listed here cover the whole window, without the tab bar. The tabs are in (tabs)/_layout.tsx.
 */
export default function RootLayout() {
  useFonts({ SpaceGrotesk_500Medium, SpaceGrotesk_600SemiBold, SpaceGrotesk_700Bold });
  const [introDone, setIntroDone] = useState(false);
  const endIntro = useCallback(() => setIntroDone(true), []);

  return (
    <View className="flex-1 bg-screen">
      <App />
      {!introDone && <Intro onDone={endIntro} />}
    </View>
  );
}

/** The screens, or the login when nobody is signed in. */
function App() {
  const { data: session, isPending, error, refetch } = authClient.useSession();
  const wide = useWide();
  // The session is checked again each time the window comes back to the front. Only the first check
  // may hide the screen: later on that would empty a half-filled login form.
  const [answered, setAnswered] = useState(false);
  if (!answered && !isPending && !error) setAnswered(true);
  if (!answered) {
    if (!error) return null;
    return <LoadError message="Server tidak bisa dihubungi. Cek internet." onRetry={refetch} />;
  }
  if (!session) return <Login />;
  return (
    <VaultGate key={session.user.id} userId={session.user.id}>
      <Stack
        screenOptions={{
          ...headerOptions,
          headerBackTitle: 'Kembali',
          headerTitleAlign: wide ? 'center' : 'left',
          contentStyle: { backgroundColor: colors.screen },
        }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="transaction" options={{ title: 'Transaksi' }} />
        <Stack.Screen name="budget" options={{ title: 'Anggaran bulanan' }} />
        <Stack.Screen name="recurring" options={{ title: 'Transaksi berulang' }} />
        <Stack.Screen name="categories" options={{ title: 'Kategori' }} />
        <Stack.Screen name="category" options={{ title: 'Ubah kategori' }} />
        <Stack.Screen name="accounts" options={{ title: 'Akun' }} />
        <Stack.Screen name="about" options={{ title: 'Tentang' }} />
      </Stack>
    </VaultGate>
  );
}
