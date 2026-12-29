import { z } from 'zod';

import { dayInMonth, shiftMonth } from '@/lib/format';

/**
 * What counts as valid data. The forms use this to show messages, and the server uses it again,
 * because anyone can send a request without going through the forms.
 */

export const categoryType = z.enum(['income', 'expense']);

/** What a valid transaction looks like. The messages appear under the form fields. */
export const transactionInput = z.object({
  amount: z.int('Isi nominal').positive('Isi nominal').max(999_999_999_999, 'Nominal terlalu besar'),
  categoryId: z.int().positive('Pilih kategori'),
  date: z.iso.date(),
  note: z.string().trim().max(200, 'Catatan maksimal 200 karakter'),
});
export type TransactionInput = z.infer<typeof transactionInput>;

/** An account that the owner adds. */
export const accountInput = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email('Email tidak valid')),
  password: z.string().min(10, 'Password minimal 10 huruf').max(128, 'Password maksimal 128 huruf'),
});
export type AccountInput = z.infer<typeof accountInput>;

/** What a valid backup file looks like. A new field needs a default, or older files stop importing. */
export const backupSchema = z.object({
  // The app's first name. Changing it would refuse every backup made so far.
  app: z.literal('dompehku'),
  version: z.literal(1),
  categories: z.array(
    z.object({
      id: z.int().positive(),
      name: z.string().trim().min(1),
      type: categoryType,
      // Backups made before budgets existed do not have this field.
      budget: z.int().positive().nullable().default(null),
    }),
  ),
  transactions: z.array(transactionInput.extend({ id: z.int().positive() })),
  // Backups made before recurring transactions existed do not have this list.
  recurring: z
    .array(
      transactionInput.pick({ amount: true, categoryId: true, note: true }).extend({
        id: z.int().positive(),
        day: z.int().min(1).max(31),
        nextDate: z.iso.date(),
      }),
    )
    .default([]),
});
export type Backup = z.infer<typeof backupSchema>;

/** Throws when the text is not a valid Dimsaku backup. */
export function parseBackup(text: string): Backup {
  return backupSchema.parse(JSON.parse(text));
}

/** The most results a search over all months returns. */
export const SEARCH_LIMIT = 100;

/** The first monthly date after both the first transaction and today, so no past months get filled in. */
export function firstRepeat(date: string, today: string) {
  const day = Number(date.slice(8));
  const from = date > today ? date : today;
  const sameMonth = dayInMonth(from.slice(0, 7), day);
  return sameMonth > from ? sameMonth : dayInMonth(shiftMonth(from.slice(0, 7), 1), day);
}
