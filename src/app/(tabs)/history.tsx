import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, SectionList, TextInput, View } from 'react-native';

import { inputClass } from '@/components/amount-input';
import { Loaded } from '@/components/loaded';
import { Logo } from '@/components/logo';
import { MonthSwitcher } from '@/components/month-switcher';
import { Text } from '@/components/text';
import { TransactionRow } from '@/components/transaction-row';
import { useApi } from '@/hooks/use-api';
import { api, type Result } from '@/lib/api';
import colors from '@/lib/colors';
import { currentMonth, formatDay, formatRupiah, today } from '@/lib/format';
import { centered } from '@/lib/page';
import { SEARCH_LIMIT } from '@/lib/rules';
import { groupByDay } from '@/lib/summary';
import type { CategoryType } from '@/server/queries';

const TYPE_FILTERS = [
  { label: 'Semua', type: undefined },
  { label: 'Pemasukan', type: 'income' },
  { label: 'Pengeluaran', type: 'expense' },
] as const;

/** How long to wait after the last key before searching, so not every letter is a request. */
const TYPING_MS = 300;

/** Tab "Histori": one month of transactions, or results from every month while the search box has text. */
export default function HistoryScreen() {
  // The month lives in the address, so "Lihat semua" on the home screen can choose it.
  const { month = currentMonth() } = useLocalSearchParams<{ month?: string }>();
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');
  const [type, setType] = useState<CategoryType>();
  const searching = query !== '';

  useEffect(() => {
    const timer = setTimeout(() => setQuery(text.trim()), TYPING_MS);
    return () => clearTimeout(timer);
  }, [text]);

  const state = useApi(
    useCallback(
      () => api('history', { today: today(), type, ...(query ? { text: query } : { month }) }),
      [query, type, month],
    ),
  );

  return (
    <View className="flex-1">
      {/* Search box and filters. They stay in place while the list scrolls. */}
      <View className="border-b border-line">
        <View className="gap-3 px-4 pb-3 pt-1" style={centered}>
          <View>
            <TextInput
              accessibilityLabel="Cari transaksi"
              className={`${inputClass} pr-14`}
              placeholder="Cari catatan, kategori, nominal"
              placeholderTextColor={colors.muted}
              returnKeyType="search"
              value={text}
              onChangeText={setText}
            />
            {text !== '' && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Hapus pencarian"
                onPress={() => setText('')}
                className="absolute bottom-0 right-0 top-0 w-14 items-center justify-center active:opacity-60">
                <Text className="text-2xl font-heavy text-muted">×</Text>
              </Pressable>
            )}
          </View>
          <View className="flex-row gap-2">
            {TYPE_FILTERS.map((filter) => {
              const checked = type === filter.type;
              return (
                <Pressable
                  key={filter.label}
                  accessibilityRole="radio"
                  aria-checked={checked}
                  onPress={() => setType(filter.type)}
                  className={`flex-1 items-center rounded-xl border px-1 py-2.5 ${checked ? 'border-gain bg-gain-soft' : 'border-line bg-card'}`}>
                  <Text className={`text-sm font-heavy ${checked ? 'text-gain' : 'text-muted'}`}>
                    {filter.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          {searching ? (
            <Text className="px-1 text-muted">Hasil dari semua bulan</Text>
          ) : (
            <MonthSwitcher month={month} onChange={(next) => router.setParams({ month: next })} />
          )}
        </View>
      </View>

      <Loaded state={state}>{(result) => <Results result={result} searching={searching} />}</Loaded>
    </View>
  );
}

/** The transactions, one card per day. */
function Results({ result, searching }: { result: Result<'history'>; searching: boolean }) {
  return (
    <SectionList
      sections={groupByDay(result.items)}
      keyExtractor={(item) => String(item.id)}
      stickySectionHeadersEnabled={false}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ ...centered, padding: 16 }}
      ListHeaderComponent={
        <View className="flex-row flex-wrap justify-between gap-x-3 px-1">
          <Text className="text-muted">
            {result.count} transaksi
            {result.count > result.items.length && `, tampil ${SEARCH_LIMIT} terbaru`}
          </Text>
          <View className="flex-row gap-3">
            {result.income > 0 && (
              <Text className="font-heavy text-gain">+{formatRupiah(result.income)}</Text>
            )}
            {result.expense > 0 && (
              <Text className="font-heavy text-loss">-{formatRupiah(result.expense)}</Text>
            )}
          </View>
        </View>
      }
      ListEmptyComponent={
        <View className="items-center gap-3 py-8">
          <Logo size={64} />
          <Text className="text-center text-muted">
            {searching ? 'Tidak ada transaksi yang cocok.' : 'Belum ada transaksi di bulan ini.'}
          </Text>
        </View>
      }
      renderSectionHeader={({ section }) => (
        <View className="flex-row justify-between gap-3 px-1 pb-2 pt-6">
          <Text className="font-heavy text-ink">{formatDay(section.date)}</Text>
          <Text className="text-muted">{formatRupiah(section.total)}</Text>
        </View>
      )}
      renderItem={({ item, index, section }) => {
        const first = index === 0 ? 'rounded-t-2xl border-t' : 'border-t';
        const last = index === section.data.length - 1 ? 'rounded-b-2xl border-b' : '';
        return (
          <TransactionRow
            item={item}
            detail={item.note}
            className={`border-x border-line bg-card p-4 ${first} ${last}`}
          />
        );
      }}
    />
  );
}
