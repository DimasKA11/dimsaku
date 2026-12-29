import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, TextInput } from 'react-native';

import { inputClass } from '@/components/amount-input';
import { Button } from '@/components/button';
import { CategoryPicker } from '@/components/category-picker';
import { Loaded } from '@/components/loaded';
import { Panel } from '@/components/panel';
import { Text } from '@/components/text';
import { useAction } from '@/hooks/use-action';
import { useApi } from '@/hooks/use-api';
import { api, type Result } from '@/lib/api';
import { ask } from '@/lib/dialog';
import { page } from '@/lib/page';

/** Screen "Ubah kategori": rename or delete one category (/category?id=3). */
export default function CategoryScreen() {
  const id = Number(useLocalSearchParams<{ id: string }>().id);
  const state = useApi(
    useCallback(() => Promise.all([api('listCategories', {}), api('countCategoryUse', { id })]), [id]),
  );
  return (
    <Loaded state={state}>
      {([categories, use]) => {
        const category = categories.find((c) => c.id === id);
        if (category) return <CategoryForm category={category} categories={categories} use={use} />;
        return <Text className="p-6 text-center text-base text-muted">Kategori ini sudah tidak ada.</Text>;
      }}
    </Loaded>
  );
}

type FormProps = {
  category: Result<'listCategories'>[number];
  categories: Result<'listCategories'>;
  use: Result<'countCategoryUse'>;
};

function CategoryForm({ category, categories, use }: FormProps) {
  const { id } = category;
  const [name, setName] = useState(category.name);
  const [error, setError] = useState('');
  const [moveTo, setMoveTo] = useState(0);

  const others = categories.filter((c) => c.type === category.type && c.id !== id);
  const target = others.find((c) => c.id === moveTo);
  const inUse = use.transactions + use.recurring > 0;
  const useText = [
    use.transactions && `${use.transactions} transaksi`,
    use.recurring && `${use.recurring} transaksi berulang`,
  ]
    .filter(Boolean)
    .join(' dan ');

  const saving = useAction('Kategori gagal disimpan');
  const save = () =>
    saving.run(async () => {
      if (!(await api('renameCategory', { id, name }))) {
        setError('Nama ini sudah dipakai kategori lain.');
        return;
      }
      router.dismissTo('/categories');
      return true;
    });

  const deleting = useAction('Kategori gagal dihapus');
  const confirmDelete = () => {
    const moved = target ? `${useText} pindah ke ${target.name}. ` : '';
    if (!ask(`Hapus ${category.name}?`, `${moved}Kategori dan anggarannya tidak bisa dikembalikan.`)) return;
    deleting.run(async () => {
      await api('deleteCategory', { id, moveTo: target?.id });
      router.dismissTo('/categories');
      return true;
    });
  };
  const busy = saving.busy || deleting.busy;

  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={page}>
      <Panel className="gap-3">
        <Text className="font-heavy text-ink">Nama</Text>
        <TextInput
          accessibilityLabel="Nama kategori"
          className={inputClass}
          maxLength={30}
          value={name}
          onChangeText={(value) => {
            setName(value);
            setError('');
          }}
        />
        {error !== '' && (
          <Text accessibilityRole="alert" className="text-sm text-loss">
            {error}
          </Text>
        )}
        <Button
          title="Simpan"
          disabled={busy || !name.trim() || name.trim() === category.name}
          onPress={save}
        />
      </Panel>
      <Panel className="gap-3">
        <Text className="font-heavy text-ink">Hapus kategori</Text>
        {!inUse && <Text className="text-muted">Kategori ini belum dipakai transaksi apa pun.</Text>}
        {inUse && others.length === 0 && (
          <Text className="text-muted">
            Dipakai {useText}. Buat kategori lain dulu supaya ada tempat memindahkannya.
          </Text>
        )}
        {inUse && others.length > 0 && (
          <>
            <Text className="text-muted">Dipakai {useText}. Pilih kategori penggantinya:</Text>
            <CategoryPicker categories={others} value={moveTo} onChange={setMoveTo} />
          </>
        )}
        <Button
          title="Hapus kategori"
          variant="danger"
          disabled={busy || (inUse && !target)}
          onPress={confirmDelete}
        />
      </Panel>
    </ScrollView>
  );
}
