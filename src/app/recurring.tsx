import { useCallback } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { CategoryIcon } from '@/components/category-icon';
import { Loaded } from '@/components/loaded';
import { Panel } from '@/components/panel';
import { Text } from '@/components/text';
import { useAction } from '@/hooks/use-action';
import { useApi } from '@/hooks/use-api';
import { api, type Result } from '@/lib/api';
import { ask } from '@/lib/dialog';
import { formatDate, formatRupiah } from '@/lib/format';
import { page } from '@/lib/page';

/** Screen "Transaksi berulang": the list, and a button to stop each one. */
export default function RecurringScreen() {
  const state = useApi(useCallback(() => api('listRecurring', {}), []));
  return <Loaded state={state}>{(items) => <RecurringList items={items} onChange={state.reload} />}</Loaded>;
}

type ListProps = { items: Result<'listRecurring'>; onChange: () => void };

function RecurringList({ items, onChange }: ListProps) {
  const { busy, run } = useAction('Transaksi berulang gagal dihentikan');

  const confirmStop = (item: (typeof items)[number]) => {
    const name = item.note || item.category;
    if (
      !ask(`Hentikan ${name}?`, 'Transaksi ini tidak dicatat otomatis lagi. Yang sudah tercatat tetap ada.')
    )
      return;
    run(async () => {
      await api('deleteRecurring', { id: item.id });
      onChange();
    });
  };

  return (
    <ScrollView contentContainerStyle={page}>
      <Text className="text-base text-muted">
        Dicatat otomatis tiap bulan saat Dimsaku dibuka. Untuk menambah, nyalakan &quot;Ulangi tiap
        bulan&quot; waktu mencatat transaksi.
      </Text>
      {items.length === 0 && (
        <Text className="py-8 text-center text-muted">Belum ada transaksi berulang.</Text>
      )}
      {items.map((item) => (
        <Panel key={item.id} className="gap-3">
          <View className="flex-row items-center gap-3">
            <CategoryIcon id={item.categoryId} name={item.category} />
            <View className="flex-1">
              <Text className="font-strong text-ink">{item.note || item.category}</Text>
              <Text className="text-sm text-muted">
                Tiap tanggal {item.day}, berikutnya {formatDate(item.nextDate)}
              </Text>
            </View>
          </View>
          <View className="flex-row items-center justify-between gap-3 border-t border-line pt-1">
            <Text className={`font-heavy ${item.type === 'income' ? 'text-gain' : 'text-loss'}`}>
              {item.type === 'income' ? '+' : '-'}
              {formatRupiah(item.amount)}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Hentikan ${item.note || item.category}`}
              disabled={busy}
              onPress={() => confirmStop(item)}
              className="px-2 py-3 active:opacity-60">
              <Text className="font-strong text-loss">Hentikan</Text>
            </Pressable>
          </View>
        </Panel>
      ))}
    </ScrollView>
  );
}
