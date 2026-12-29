import { Link } from 'expo-router';
import { useCallback } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { CategoryIcon } from '@/components/category-icon';
import { Icon } from '@/components/icon';
import { Loaded } from '@/components/loaded';
import { Panel } from '@/components/panel';
import { Text } from '@/components/text';
import { useApi } from '@/hooks/use-api';
import { api, type Result } from '@/lib/api';
import colors from '@/lib/colors';
import { page } from '@/lib/page';

/** Screen "Kategori": the list. Tapping one opens category.tsx. */
export default function CategoriesScreen() {
  const state = useApi(useCallback(() => api('listCategories', {}), []));
  return <Loaded state={state}>{(categories) => <CategoryList categories={categories} />}</Loaded>;
}

function CategoryList({ categories }: { categories: Result<'listCategories'> }) {
  return (
    <ScrollView contentContainerStyle={page}>
      <Text className="text-base text-muted">
        Ketuk kategori untuk mengganti nama atau menghapusnya. Kategori baru dibuat waktu mencatat transaksi.
      </Text>
      {(['expense', 'income'] as const).map((type) => (
        <View key={type} className="gap-2">
          <Text className="px-1 font-heavy text-ink">{type === 'income' ? 'Pemasukan' : 'Pengeluaran'}</Text>
          <Panel className="py-1">
            {categories
              .filter((c) => c.type === type)
              .map((c, index) => (
                <Link key={c.id} href={{ pathname: '/category', params: { id: c.id } }} asChild>
                  <Pressable
                    accessibilityRole="button"
                    className={`flex-row items-center gap-3 py-3 active:opacity-60 ${index > 0 ? 'border-t border-line' : ''}`}>
                    <CategoryIcon id={c.id} name={c.name} />
                    <Text className="flex-1 font-strong text-ink">{c.name}</Text>
                    <Icon name="right" color={colors.muted} />
                  </Pressable>
                </Link>
              ))}
          </Panel>
        </View>
      ))}
    </ScrollView>
  );
}
