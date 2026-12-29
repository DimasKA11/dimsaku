import * as DocumentPicker from 'expo-document-picker';
import { Link, router, type Href } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { Button } from '@/components/button';
import { Icon, type IconName } from '@/components/icon';
import { Panel } from '@/components/panel';
import { Text } from '@/components/text';
import { useAction } from '@/hooks/use-action';
import { useApi } from '@/hooks/use-api';
import { api } from '@/lib/api';
import { authClient } from '@/lib/auth-client';
import colors from '@/lib/colors';
import { ask } from '@/lib/dialog';
import { today } from '@/lib/format';
import { page } from '@/lib/page';
import { parseBackup, type Backup } from '@/lib/rules';
import { getTheme, setTheme, type Theme } from '@/lib/theme';

const themes: [Theme, string][] = [
  ['light', 'Terang'],
  ['dark', 'Gelap'],
  ['system', 'Ikut sistem'],
];

/** Downloads a backup file with all data of this account. */
async function exportData() {
  const backup = await api('createBackup', {});
  const url = URL.createObjectURL(new Blob([JSON.stringify(backup)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `dimsaku-${today()}.json`;
  link.click();
  // Right away would be too early: some browsers are still reading the file.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Lets the user pick a backup file and replaces all data after a confirmation. */
async function importData() {
  // Any file type: phones often do not recognise .json files as JSON.
  const picked = await DocumentPicker.getDocumentAsync();
  if (picked.canceled) return;
  let backup: Backup;
  try {
    backup = parseBackup(await picked.assets[0].file!.text());
  } catch {
    throw new Error('File ini bukan cadangan Dimsaku yang valid.');
  }
  const sure = ask(
    'Ganti semua data?',
    `Semua data di akun ini akan diganti dengan ${backup.transactions.length} transaksi dari file. Ekspor dulu kalau data sekarang masih diperlukan.`,
  );
  if (!sure) return;
  await api('restoreBackup', backup);
  router.navigate('/');
}

async function signOut() {
  const { error } = await authClient.signOut();
  if (error) throw new Error('Cek internet, lalu coba lagi.');
}

/** Tab "Pengaturan": links to other screens, the theme, export, import, and signing out. */
export default function SettingsScreen() {
  const { data: session } = authClient.useSession();
  const { data: isOwner } = useApi(useCallback(() => api('isOwner', {}), []));
  const exporting = useAction('Ekspor gagal');
  const importing = useAction('Impor gagal');
  const leaving = useAction('Gagal keluar');

  return (
    <ScrollView contentContainerStyle={page}>
      <Panel className="py-1">
        <LinkRow href="/categories" icon="tag" title="Kategori" />
        <View className="h-px bg-line" />
        <LinkRow href="/recurring" icon="repeat" title="Transaksi berulang" />
        <View className="h-px bg-line" />
        {isOwner && (
          <>
            <LinkRow href="/accounts" icon="user" title="Tambah akun" />
            <View className="h-px bg-line" />
          </>
        )}
        <LinkRow href="/about" icon="info" title="Tentang Dimsaku" />
      </Panel>
      <Card icon="theme" title="Tema" text="Berlaku di perangkat ini.">
        <ThemePicker />
      </Card>
      <Card
        icon="upload"
        title="Ekspor"
        text="Unduh semua data sebagai file cadangan. File ini tidak dienkripsi, jadi simpan di tempat yang aman.">
        <Button
          title={exporting.busy ? 'Menyiapkan...' : 'Ekspor data'}
          disabled={exporting.busy}
          onPress={() => exporting.run(exportData)}
        />
      </Card>
      <Card
        icon="download"
        title="Impor"
        text="Masukkan data dari file cadangan, termasuk dari aplikasi Android. Semua data di akun ini akan diganti.">
        <Button
          title={importing.busy ? 'Mengimpor...' : 'Impor data'}
          variant="secondary"
          disabled={importing.busy}
          onPress={() => importing.run(importData)}
        />
      </Card>
      <Card icon="user" title="Akun" text={session?.user.email ?? ''}>
        <Button
          title="Keluar"
          variant="secondary"
          disabled={leaving.busy}
          onPress={() => leaving.run(signOut)}
        />
      </Card>
    </ScrollView>
  );
}

function ThemePicker() {
  const [theme, setChosen] = useState(getTheme);
  return (
    <View accessibilityRole="radiogroup" aria-label="Tema" className="flex-row rounded-2xl bg-screen p-1">
      {themes.map(([value, title]) => (
        <Pressable
          key={value}
          accessibilityRole="radio"
          aria-checked={theme === value}
          onPress={() => {
            setTheme(value);
            setChosen(value);
          }}
          className={`flex-1 items-center rounded-xl py-3 ${theme === value ? 'bg-gain' : ''}`}>
          <Text className={`font-heavy ${theme === value ? 'text-screen' : 'text-muted'}`}>{title}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/** A row that opens another screen. */
function LinkRow({ href, icon, title }: { href: Href; icon: IconName; title: string }) {
  return (
    <Link href={href} asChild>
      <Pressable accessibilityRole="button" className="flex-row items-center gap-3 py-4 active:opacity-60">
        <Icon name={icon} color={colors.gain.DEFAULT} />
        <Text className="flex-1 text-lg font-heavy text-ink">{title}</Text>
        <Icon name="right" color={colors.muted} />
      </Pressable>
    </Link>
  );
}

/** One setting: a title, an explanation, and its controls. */
type CardProps = {
  icon: IconName;
  title: string;
  text: string;
  children: React.ReactNode;
};

function Card({ icon, title, text, children }: CardProps) {
  return (
    <Panel className="gap-3">
      <View className="flex-row items-center gap-3">
        <Icon name={icon} color={colors.gain.DEFAULT} />
        <Text className="flex-1 text-lg font-heavy text-ink">{title}</Text>
      </View>
      <Text className="text-base text-muted">{text}</Text>
      {children}
    </Panel>
  );
}
