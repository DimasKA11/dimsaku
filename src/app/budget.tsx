import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, View } from 'react-native';

import { AmountInput, inputClass } from '@/components/amount-input';
import { BottomBar } from '@/components/bottom-bar';
import { Button } from '@/components/button';
import { CategoryIcon } from '@/components/category-icon';
import { Loaded } from '@/components/loaded';
import { Text } from '@/components/text';
import { useAction } from '@/hooks/use-action';
import { useApi } from '@/hooks/use-api';
import { api, type Result } from '@/lib/api';
import { page } from '@/lib/page';

/** Screen "Anggaran bulanan": a monthly limit for each expense category. */
export default function BudgetScreen() {
  const state = useApi(useCallback(() => api('listCategories', {}), []));
  return <Loaded state={state}>{(categories) => <BudgetForm categories={categories} />}</Loaded>;
}

function BudgetForm({ categories }: { categories: Result<'listCategories'> }) {
  const [items, setItems] = useState(() =>
    categories
      .filter((c) => c.type === 'expense')
      .map((c) => ({ id: c.id, name: c.name, budget: c.budget ?? 0 })),
  );

  const { busy, run } = useAction('Anggaran gagal disimpan');
  const save = () =>
    run(async () => {
      await api(
        'saveBudgets',
        items.map(({ id, budget }) => ({ id, budget })),
      );
      router.dismissTo('/');
      return true;
    });

  return (
    <View className="flex-1">
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={page}>
        <Text className="text-base text-muted">
          Batas pengeluaran tiap bulan, berlaku untuk semua bulan. Kosongkan kalau tidak perlu batas.
        </Text>
        <View className="rounded-2xl border border-line bg-card px-4 py-1">
          {items.map((item, index) => (
            <View
              key={item.id}
              className={`flex-row items-center gap-3 py-3 ${index > 0 ? 'border-t border-line' : ''}`}>
              <CategoryIcon id={item.id} name={item.name} />
              <Text className="flex-1 font-strong text-ink">{item.name}</Text>
              <AmountInput
                label={`Anggaran ${item.name} dalam rupiah`}
                className={`${inputClass} w-40 text-right`}
                placeholder="Tanpa batas"
                value={item.budget}
                onChange={(budget) =>
                  setItems(items.map((other) => (other.id === item.id ? { ...other, budget } : other)))
                }
              />
            </View>
          ))}
        </View>
      </ScrollView>
      <BottomBar>
        <Button title={busy ? 'Menyimpan...' : 'Simpan'} disabled={busy} onPress={save} />
      </BottomBar>
    </View>
  );
}
