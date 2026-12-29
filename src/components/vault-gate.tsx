import { useEffect, useState, type ComponentProps } from 'react';
import { ActivityIndicator, ScrollView, TextInput, View } from 'react-native';

import { inputClass } from '@/components/amount-input';
import { Button } from '@/components/button';
import { LoadError } from '@/components/loaded';
import { Logo } from '@/components/logo';
import { Panel } from '@/components/panel';
import { Text } from '@/components/text';
import { useAction } from '@/hooks/use-action';
import colors from '@/lib/colors';
import { newRecoveryCode } from '@/lib/crypto';
import { signOut } from '@/lib/sign-out';
import { createVault, findVault, recover, unlock } from '@/lib/vault';

const MIN_LENGTH = 12;

/** What is wrong with a new passphrase, or an empty text. */
const problem = (passphrase: string, again: string) => {
  if (passphrase.length < MIN_LENGTH) return `Kata kunci minimal ${MIN_LENGTH} huruf`;
  return passphrase === again ? '' : 'Kedua kata kunci tidak sama';
};

type FormProps = { userId: string; onOpen: () => void };

/** Shows the app once the records of this account are unlocked, and until then asks for the passphrase. */
export function VaultGate({ userId, children }: { userId: string; children: React.ReactNode }) {
  const [state, setState] = useState<'loading' | 'new' | 'locked' | 'open'>('loading');
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    findVault(userId).then(
      (found) => active && setState(found),
      (failure: Error) => active && setError(failure.message),
    );
    return () => {
      active = false;
    };
  }, [userId, attempt]);

  if (state === 'open') return children;
  if (error) {
    const retry = () => {
      setError('');
      setAttempt((n) => n + 1);
    };
    return <LoadError message={error} onRetry={retry} />;
  }
  if (state === 'loading') {
    return (
      <View className="flex-1 items-center justify-center">
        <ActivityIndicator size="large" color={colors.gain.DEFAULT} accessibilityLabel="Memuat" />
      </View>
    );
  }
  const Form = state === 'new' ? CreateForm : UnlockForm;
  return <Form userId={userId} onOpen={() => setState('open')} />;
}

/** The first time: choose a passphrase, then write down the recovery code. */
function CreateForm({ userId, onOpen }: FormProps) {
  const [passphrase, setPassphrase] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState('');
  const [code, setCode] = useState('');
  const { busy, run } = useAction('Catatan gagal dikunci');

  if (code) {
    const create = () =>
      run(async () => {
        await createVault(userId, passphrase, code);
        onOpen();
        return true;
      });
    return (
      <Page title="Simpan kode cadangan">
        <Text className="text-base text-muted">
          Tulis kode ini di kertas atau simpan di pengelola password. Kodenya hanya muncul sekali.
        </Text>
        <Panel>
          <Text selectable className="text-center font-heavy text-xl text-gain">
            {code}
          </Text>
        </Panel>
        <Text className="text-base text-loss">
          Kalau kata kunci dan kode ini sama-sama hilang, catatanmu tidak bisa dibuka lagi oleh siapa pun.
        </Text>
        <Button title={busy ? 'Mengunci...' : 'Sudah kusimpan, lanjut'} disabled={busy} onPress={create} />
      </Page>
    );
  }

  const next = () => {
    const wrong = problem(passphrase, again);
    setError(wrong);
    if (!wrong) setCode(newRecoveryCode());
  };
  return (
    <Page title="Buat kata kunci data">
      <Text className="text-base text-muted">
        Catatanmu dikunci di perangkat ini sebelum disimpan di server, jadi pengelola Dimsaku tidak bisa
        membacanya. Kata kunci diminta sekali di setiap perangkat baru.
      </Text>
      <Text className="text-base text-muted">
        Pakai yang susah ditebak, misalnya empat kata acak. Jangan sama dengan password masuk.
      </Text>
      <Field label="Kata kunci data" value={passphrase} onChangeText={setPassphrase} secureTextEntry />
      <Field
        label="Ulangi kata kunci"
        value={again}
        onChangeText={setAgain}
        onSubmitEditing={next}
        secureTextEntry
      />
      <Problem text={error} />
      <Button title="Lanjut" onPress={next} />
    </Page>
  );
}

/** On a device that does not have the key yet. */
function UnlockForm({ userId, onOpen }: FormProps) {
  const [passphrase, setPassphrase] = useState('');
  const [forgot, setForgot] = useState(false);
  const [error, setError] = useState('');
  const { busy, run } = useAction('Catatan gagal dibuka');

  if (forgot) return <RecoverForm userId={userId} onOpen={onOpen} onBack={() => setForgot(false)} />;
  const open = () => {
    setError(passphrase ? '' : 'Isi kata kunci data');
    if (!passphrase) return;
    run(async () => {
      await unlock(userId, passphrase);
      onOpen();
      return true;
    });
  };
  return (
    <Page title="Buka catatanmu">
      <Text className="text-base text-muted">
        Masukkan kata kunci data, bukan password masuk. Perangkat ini mengingatnya sampai kamu keluar.
      </Text>
      <Field
        label="Kata kunci data"
        value={passphrase}
        onChangeText={setPassphrase}
        onSubmitEditing={open}
        secureTextEntry
      />
      <Problem text={error} />
      <Button title={busy ? 'Membuka...' : 'Buka'} disabled={busy} onPress={open} />
      <Button title="Lupa kata kunci" variant="secondary" disabled={busy} onPress={() => setForgot(true)} />
    </Page>
  );
}

/** Opens with the recovery code and sets a new passphrase. */
function RecoverForm({ userId, onOpen, onBack }: FormProps & { onBack: () => void }) {
  const [code, setCode] = useState('');
  const [passphrase, setPassphrase] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState('');
  const { busy, run } = useAction('Catatan gagal dibuka');

  const save = () => {
    const wrong = code.trim() ? problem(passphrase, again) : 'Isi kode cadangan';
    setError(wrong);
    if (wrong) return;
    run(async () => {
      await recover(userId, code, passphrase);
      onOpen();
      return true;
    });
  };
  return (
    <Page title="Buka dengan kode cadangan">
      <Field label="Kode cadangan" value={code} onChangeText={setCode} autoCapitalize="characters" />
      <Field label="Kata kunci baru" value={passphrase} onChangeText={setPassphrase} secureTextEntry />
      <Field
        label="Ulangi kata kunci baru"
        value={again}
        onChangeText={setAgain}
        onSubmitEditing={save}
        secureTextEntry
      />
      <Problem text={error} />
      <Button title={busy ? 'Membuka...' : 'Simpan dan buka'} disabled={busy} onPress={save} />
      <Button title="Kembali" variant="secondary" disabled={busy} onPress={onBack} />
    </Page>
  );
}

/** The frame of these screens, with a way out for someone who signed in to the wrong account. */
function Page({ title, children }: { title: string; children: React.ReactNode }) {
  const leaving = useAction('Gagal keluar');
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerClassName="min-h-full items-center justify-center p-6">
      <View className="w-full max-w-sm gap-4">
        <View className="items-center gap-3">
          <Logo size={64} />
          <Text accessibilityRole="header" className="text-center font-heavy text-2xl text-ink">
            {title}
          </Text>
        </View>
        {children}
        <Button
          title="Keluar"
          variant="secondary"
          disabled={leaving.busy}
          onPress={() => leaving.run(signOut)}
        />
      </View>
    </ScrollView>
  );
}

function Field({ label, ...props }: ComponentProps<typeof TextInput> & { label: string }) {
  return (
    <View className="gap-2">
      <Text className="font-strong text-base text-ink">{label}</Text>
      <TextInput
        accessibilityLabel={label}
        className={inputClass}
        autoCapitalize="none"
        autoComplete="off"
        {...props}
      />
    </View>
  );
}

function Problem({ text }: { text: string }) {
  if (!text) return null;
  return (
    <Text accessibilityRole="alert" className="text-base text-loss">
      {text}
    </Text>
  );
}
