import { useCallback, useState } from 'react';
import { ScrollView, View } from 'react-native';

import { Loaded } from '@/components/loaded';
import { MonthChart } from '@/components/month-chart';
import { MonthSwitcher } from '@/components/month-switcher';
import { Panel } from '@/components/panel';
import { Text } from '@/components/text';
import { useApi } from '@/hooks/use-api';
import { api, type Result } from '@/lib/api';
import { currentMonth, formatMonth, formatRupiah, today } from '@/lib/format';
import { page } from '@/lib/page';

/** Tab "Grafik": six months of income and expenses, ending at the chosen month. */
export default function StatsScreen() {
  const [lastMonth, setLastMonth] = useState(currentMonth);
  // The month highlighted in both the chart and the table.
  const [selected, setSelected] = useState(lastMonth);
  const state = useApi(useCallback(() => api('stats', { lastMonth, today: today() }), [lastMonth]));

  const changeMonth = (month: string) => {
    setLastMonth(month);
    setSelected(month);
  };

  return (
    <Loaded state={state}>
      {(months) => (
        <Stats
          months={months}
          lastMonth={lastMonth}
          selected={selected}
          onMonth={changeMonth}
          onSelect={setSelected}
        />
      )}
    </Loaded>
  );
}

type StatsProps = {
  months: Result<'stats'>;
  lastMonth: string;
  selected: string;
  onMonth: (month: string) => void;
  onSelect: (month: string) => void;
};

function Stats({ months, lastMonth, selected, onMonth, onSelect }: StatsProps) {
  return (
    <ScrollView contentContainerStyle={page}>
      <Panel className="gap-4">
        <MonthSwitcher month={lastMonth} onChange={onMonth} />
        <Text className="font-heavy text-ink">Pemasukan dan pengeluaran, 6 bulan</Text>
        {months.some((m) => m.income || m.expense) ? (
          <MonthChart months={months} selected={selected} onSelect={onSelect} />
        ) : (
          <Text className="py-8 text-center text-muted">Belum ada transaksi dalam 6 bulan ini.</Text>
        )}
      </Panel>

      {/* The same numbers as a table, newest month first */}
      <View className="overflow-hidden rounded-2xl border border-line bg-card">
        {months.toReversed().map((m, index) => (
          <View
            key={m.month}
            className={`gap-1 p-4 ${index > 0 ? 'border-t border-line' : ''} ${m.month === selected ? 'bg-wash' : ''}`}>
            <View className="flex-row justify-between gap-3">
              <Text className="font-heavy text-ink">{formatMonth(m.month)}</Text>
              <Text className="font-heavy text-ink">{formatRupiah(m.income - m.expense)}</Text>
            </View>
            <View className="flex-row justify-between gap-3">
              <Text className="text-sm text-gain">
                {m.income > 0 && '+'}
                {formatRupiah(m.income)}
              </Text>
              <Text className="text-sm text-loss">
                {m.expense > 0 && '-'}
                {formatRupiah(m.expense)}
              </Text>
            </View>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}
