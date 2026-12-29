import { useState } from 'react';
import { TextInput, View } from 'react-native';

import { inputClass } from '@/components/amount-input';
import { Button } from '@/components/button';
import { Logo } from '@/components/logo';
import { Text } from '@/components/text';
import { authClient } from '@/lib/auth-client';

const messages: Record<number, string> = {
  400: 'Email atau password salah',
  401: 'Email atau password salah',
  429: 'Terlalu banyak percobaan. Tunggu satu menit, lalu coba lagi.',
};

/** Shown instead of the app until someone is signed in. */
export function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const signIn = async () => {
    if (busy) return;
    if (!email.trim() || !password) return setError('Isi email dan password');
    setBusy(true);
    setError('');
    // Signing in updates the session, and the layout then replaces this screen.
    const result = await authClient.signIn
      .email({ email: email.trim(), password })
      .catch(() => ({ error: { status: 0 } }));
    if (result.error) setError(messages[result.error.status] ?? 'Tidak bisa terhubung ke server. Coba lagi.');
    setBusy(false);
  };

  return (
    <View className="flex-1 items-center justify-center bg-screen p-6">
      <View className="w-full max-w-sm gap-4">
        <View className="items-center gap-3 pb-4">
          <Logo size={80} />
          <Text className="font-heavy text-3xl text-ink">Dimsaku</Text>
          <Text className="text-base text-muted">Masuk untuk membuka catatanmu</Text>
        </View>
        <View className="gap-2">
          <Text className="font-strong text-base text-ink">Email</Text>
          <TextInput
            accessibilityLabel="Email"
            className={inputClass}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            value={email}
            onChangeText={setEmail}
            onSubmitEditing={signIn}
          />
        </View>
        <View className="gap-2">
          <Text className="font-strong text-base text-ink">Password</Text>
          <TextInput
            accessibilityLabel="Password"
            className={inputClass}
            autoCapitalize="none"
            autoComplete="current-password"
            secureTextEntry
            value={password}
            onChangeText={setPassword}
            onSubmitEditing={signIn}
          />
        </View>
        {error !== '' && (
          <Text accessibilityRole="alert" className="text-base text-loss">
            {error}
          </Text>
        )}
        <Button title={busy ? 'Sebentar...' : 'Masuk'} onPress={signIn} disabled={busy} />
      </View>
    </View>
  );
}
