import { zodResolver } from '@hookform/resolvers/zod';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { Pressable, ScrollView, TextInput, View } from 'react-native';

import { AmountInput, inputClass } from '@/components/amount-input';
import { BottomBar } from '@/components/bottom-bar';
import { Button } from '@/components/button';
import { CategoryPicker } from '@/components/category-picker';
import { DateField } from '@/components/date-field';
import { Loaded } from '@/components/loaded';
import { Panel } from '@/components/panel';
import { Text } from '@/components/text';
import { Toggle } from '@/components/toggle';
import { useAction } from '@/hooks/use-action';
import { useApi } from '@/hooks/use-api';
import { api, type Result } from '@/lib/api';
import colors from '@/lib/colors';
import { ask } from '@/lib/dialog';
import { formatDate, today } from '@/lib/format';
import { page } from '@/lib/page';
import { firstRepeat, transactionInput, type TransactionInput } from '@/lib/rules';
import type { CategoryType } from '@/server/queries';

/** The form to add a transaction, or to edit one when the address has an id (/transaction?id=3). */
export default function TransactionScreen() {
  const params = useLocalSearchParams<{ id?: string }>();
  const id = params.id ? Number(params.id) : undefined;
  const state = useApi(
    useCallback(
      () => Promise.all([api('listCategories', {}), id ? api('getTransaction', { id }) : undefined]),
      [id],
    ),
  );

  return (
    <>
      <Stack.Screen options={{ title: id ? 'Ubah transaksi' : 'Catat transaksi' }} />
      <Loaded state={state}>
        {([categories, existing]) =>
          existing === null ? (
            <Text className="p-6 text-center text-base text-muted">Transaksi ini sudah tidak ada.</Text>
          ) : (
            <TransactionForm
              id={id}
              existing={existing}
              categories={categories}
              onNewCategory={state.reload}
            />
          )
        }
      </Loaded>
    </>
  );
}

type FormProps = {
  id?: number;
  existing?: NonNullable<Result<'getTransaction'>>;
  categories: Result<'listCategories'>;
  /** Loads the categories again. */
  onNewCategory: () => void;
};

/** React Hook Form holds the values, and the rules are in transactionInput in lib/rules.ts. */
function TransactionForm({ id, existing, categories, onNewCategory }: FormProps) {
  const [type, setType] = useState<CategoryType>(existing?.type ?? 'expense');
  const [addingCategory, setAddingCategory] = useState(false);
  const [newCategory, setNewCategory] = useState('');
  const [repeat, setRepeat] = useState(false);

  const { control, handleSubmit, setValue, formState } = useForm({
    resolver: zodResolver(transactionInput),
    defaultValues: {
      amount: existing?.amount ?? 0,
      categoryId: existing?.categoryId ?? 0,
      date: existing?.date ?? today(),
      note: existing?.note ?? '',
    },
  });
  const { errors } = formState;
  const date = useWatch({ control, name: 'date' });

  const saving = useAction('Transaksi gagal disimpan');
  const onValid = (values: TransactionInput) =>
    saving.run(async () => {
      if (repeat) await api('saveRecurring', { values, today: today() });
      else await api('saveTransaction', { id, values });
      router.back();
      return true;
    });

  const deleting = useAction('Transaksi gagal dihapus');
  const confirmDelete = () => {
    if (!ask('Hapus transaksi?', 'Transaksi yang dihapus tidak bisa dikembalikan.')) return;
    deleting.run(async () => {
      await api('deleteTransaction', { id: id! });
      router.back();
      return true;
    });
  };

  const adding = useAction('Kategori gagal ditambah');
  const createCategory = () => {
    const name = newCategory.trim();
    if (!name) return;
    adding.run(async () => {
      const categoryId = await api('addCategory', { name, type });
      onNewCategory();
      setValue('categoryId', categoryId, { shouldValidate: true });
      setNewCategory('');
      setAddingCategory(false);
    });
  };

  return (
    <View className="flex-1">
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={page}>
        {/* Expense or income, and the amount */}
        <Panel className="gap-4">
          <View className="flex-row rounded-2xl bg-screen p-1">
            {(['expense', 'income'] as const).map((value) => (
              <Pressable
                key={value}
                accessibilityRole="radio"
                aria-checked={type === value}
                onPress={() => {
                  if (type === value) return;
                  setType(value);
                  setValue('categoryId', 0);
                }}
                className={`flex-1 items-center rounded-xl py-3 ${type === value ? (value === 'income' ? 'bg-gain' : 'bg-loss') : ''}`}>
                <Text className={`font-heavy ${type === value ? 'text-screen' : 'text-muted'}`}>
                  {value === 'income' ? 'Pemasukan' : 'Pengeluaran'}
                </Text>
              </Pressable>
            ))}
          </View>
          {/* The focus outline goes around the whole field, "Rp" included. */}
          <View className="flex-row items-center gap-3 rounded-xl border border-line bg-screen px-4 focus-within:outline focus-within:outline-2 focus-within:outline-gain">
            <Text className="text-2xl font-heavy text-muted">Rp</Text>
            <Controller
              control={control}
              name="amount"
              render={({ field }) => (
                <AmountInput
                  label="Nominal dalam rupiah"
                  className={`h-16 min-w-0 flex-1 font-heavy outline-none ${field.value < 1_000_000_000 ? 'text-4xl' : 'text-2xl'} ${type === 'income' ? 'text-gain' : 'text-loss'}`}
                  autoFocus={!id}
                  value={field.value}
                  onChange={field.onChange}
                />
              )}
            />
          </View>
          <ErrorText message={errors.amount?.message} />
        </Panel>

        {/* Category */}
        <Panel className="gap-3">
          <Text className="font-heavy text-ink">Kategori</Text>
          <Controller
            control={control}
            name="categoryId"
            render={({ field }) => (
              <CategoryPicker
                categories={categories.filter((c) => c.type === type)}
                value={field.value}
                onChange={field.onChange}>
                {!addingCategory && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Tambah kategori baru"
                    onPress={() => setAddingCategory(true)}
                    className="w-1/4 items-center gap-1 border-2 border-transparent px-1 py-2">
                    <View className="h-11 w-11 items-center justify-center rounded-2xl border-2 border-dashed border-idle">
                      <Text className="text-xl text-muted">+</Text>
                    </View>
                    <Text className="text-xs text-muted">Baru</Text>
                  </Pressable>
                )}
              </CategoryPicker>
            )}
          />
          {addingCategory && (
            <View className="flex-row gap-2">
              <TextInput
                accessibilityLabel="Nama kategori baru"
                autoFocus
                className={`${inputClass} min-w-0 flex-1`}
                placeholder="Nama kategori"
                placeholderTextColor={colors.muted}
                maxLength={30}
                value={newCategory}
                onChangeText={setNewCategory}
                onSubmitEditing={createCategory}
              />
              <Button
                title="Tambah"
                variant="secondary"
                disabled={!newCategory.trim() || adding.busy}
                onPress={createCategory}
              />
            </View>
          )}
          <ErrorText message={errors.categoryId?.message} />
        </Panel>

        {/* Date and note */}
        <Panel className="gap-3">
          <Text className="font-heavy text-ink">Tanggal</Text>
          <Controller
            control={control}
            name="date"
            render={({ field }) => <DateField value={field.value} onChange={field.onChange} />}
          />
          <Text className="font-heavy text-ink">Catatan (opsional)</Text>
          <Controller
            control={control}
            name="note"
            render={({ field }) => (
              <TextInput
                accessibilityLabel="Catatan"
                className={inputClass}
                placeholder="Misalnya: makan siang"
                placeholderTextColor={colors.muted}
                maxLength={200}
                value={field.value}
                onChangeText={field.onChange}
                onBlur={field.onBlur}
              />
            )}
          />
          <ErrorText message={errors.date?.message ?? errors.note?.message} />
        </Panel>

        {/* Repeat every month, only for a new transaction */}
        {!id && (
          <Panel className="flex-row items-center gap-3">
            <View className="flex-1">
              <Text className="font-heavy text-ink">Ulangi tiap bulan</Text>
              <Text className="text-sm text-muted">
                {repeat
                  ? `Berikutnya tercatat otomatis ${formatDate(firstRepeat(date, today()))}`
                  : 'Untuk gaji, kos, atau langganan'}
              </Text>
            </View>
            <Toggle label="Ulangi tiap bulan" value={repeat} onChange={setRepeat} />
          </Panel>
        )}
        {id && (
          <Button
            title={deleting.busy ? 'Menghapus...' : 'Hapus transaksi'}
            variant="danger"
            disabled={deleting.busy || saving.busy}
            onPress={confirmDelete}
          />
        )}
      </ScrollView>
      <BottomBar>
        <Button
          title={saving.busy ? 'Menyimpan...' : 'Simpan'}
          disabled={saving.busy || deleting.busy}
          onPress={() => handleSubmit(onValid)()}
        />
      </BottomBar>
    </View>
  );
}

/** A message under a field. Shows nothing without a message. */
function ErrorText({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <Text accessibilityRole="alert" className="pb-1 text-sm text-loss">
      {message}
    </Text>
  );
}
