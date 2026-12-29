import { useCallback, useState } from 'react';
import { ScrollView, TextInput } from 'react-native';

import { inputClass } from '@/components/amount-input';
import { Button } from '@/components/button';
import { Loaded } from '@/components/loaded';
import { Panel } from '@/components/panel';
import { Text } from '@/components/text';
import { useAction } from '@/hooks/use-action';
import { useApi } from '@/hooks/use-api';
import { api } from '@/lib/api';
import { ask, tell } from '@/lib/dialog';
import { page } from '@/lib/page';
import { accountInput } from '@/lib/rules';

/** Screen "Akun", only for the owner: who can log in, and a form to add someone or reset a password. */
export default function AccountsScreen() {
  const state = useApi(useCallback(() => api('listAccounts', {}), []));
  return (
    <Loaded state={state}>
      {(accounts) => {
        const emails = accounts.map((account) => account.email);
        return (
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={page}>
            <AccountForm emails={emails} onSaved={state.reload} />
            <Panel className="py-1">
              {emails.map((email, index) => (
                <Text
                  key={email}
                  className={`py-3 font-strong text-ink ${index > 0 ? 'border-t border-line' : ''}`}>
                  {email}
                </Text>
              ))}
            </Panel>
          </ScrollView>
        );
      }}
    </Loaded>
  );
}

function AccountForm({ emails, onSaved }: { emails: string[]; onSaved: () => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const { busy, run } = useAction('Akun gagal disimpan');

  const save = () => {
    const checked = accountInput.safeParse({ email, password });
    setError(checked.success ? '' : checked.error.issues[0].message);
    if (!checked.success) return;
    const exists = emails.includes(checked.data.email);
    const question = `${checked.data.email} akan keluar dari semua perangkat dan harus masuk dengan password baru.`;
    if (exists && !ask('Ganti password akun ini?', question)) return;
    run(async () => {
      await api('saveAccount', checked.data);
      setEmail('');
      setPassword('');
      onSaved();
      tell(exists ? 'Password diganti' : 'Akun dibuat', `${checked.data.email} sekarang bisa masuk.`);
    });
  };

  return (
    <Panel className="gap-3">
      <Text className="text-base text-muted">
        Setiap akun punya catatan sendiri, dikunci dengan kata kunci yang hanya diketahui orangnya. Untuk
        mengganti password masuk yang lupa, isi email yang sudah ada.
      </Text>
      <TextInput
        accessibilityLabel="Email akun"
        placeholder="Email"
        className={inputClass}
        autoCapitalize="none"
        autoComplete="off"
        keyboardType="email-address"
        value={email}
        onChangeText={setEmail}
      />
      <TextInput
        accessibilityLabel="Password akun"
        placeholder="Password, minimal 10 huruf"
        className={inputClass}
        autoCapitalize="none"
        autoComplete="off"
        value={password}
        onChangeText={setPassword}
      />
      {error !== '' && (
        <Text accessibilityRole="alert" className="text-sm text-loss">
          {error}
        </Text>
      )}
      <Button title={busy ? 'Menyimpan...' : 'Simpan akun'} disabled={busy} onPress={save} />
    </Panel>
  );
}
