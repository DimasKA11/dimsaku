# Panduan mengubah dan menambah fitur

Untuk mengerjakan Dimsaku sendiri, tanpa bantuan AI. Penjelasan cara kerja kodenya ada di [kode.md](kode.md).

## Mau ubah apa, buka file mana

| Yang mau diubah | File |
|---|---|
| Warna tema gelap dan terang | `src/global.css` |
| Tab di bawah: urutan, judul, ikon | `src/app/(tabs)/_layout.tsx` |
| Gambar ikon | `src/components/icon.tsx` |
| Tampilan navbar dan tombol (+) | `src/components/tab-bar.tsx` di HP, `src/components/side-bar.tsx` di PC |
| Isi beranda | `src/app/(tabs)/index.tsx` |
| Histori dan pencarian | `src/app/(tabs)/history.tsx` |
| Form transaksi | `src/app/transaction.tsx` |
| Kartu saldo dan garisnya | `src/components/balance-card.tsx` |
| Logo di dalam aplikasi | `src/components/logo.tsx` |
| Batas peringatan anggaran (80%) | `budgetStatus` di `src/lib/summary.ts` |
| Intro | `src/components/intro.tsx` |
| Ikon kategori | `src/components/category-icon.tsx` |
| Halaman masuk | `src/components/login.tsx` |
| Tampilan saat memuat dan saat gagal | `src/components/loaded.tsx` |
| Nama pembuat dan daftar teknologi | `src/app/about.tsx`, dan nama di `src/components/intro.tsx` |
| Ambil atau simpan data | `src/server/queries.ts`, lalu `src/server/actions.ts` |
| Aturan isian | `src/lib/rules.ts` |
| Tabel database | `src/server/schema.ts` |

Mencari sesuatu yang tidak ada di tabel? Tekan `Ctrl+Shift+F` di VS Code, lalu cari tulisan yang tampil di layar, misalnya "Atur anggaran". Hasilnya langsung menunjuk ke filenya.

## Alur kerja

1. Simpan keadaan sekarang ke git, supaya bisa kembali kalau salah: `git add -A`, lalu `git commit -m "sebelum fitur X"`.
2. Jalankan `npx expo start --web` dan buka http://localhost:8081. Perubahan langsung tampil setelah file disimpan.
3. Ubah kodenya sedikit demi sedikit, dan lihat hasilnya di browser setiap kali.
4. Jalankan `npm run check`. Perintah ini memeriksa tipe, lint, dan semua test.
5. Commit lagi kalau semuanya lolos.

`npm run check` berhenti di masalah pertama. Baca pesan yang paling atas dulu: di situ ada nama file dan nomor barisnya.

## Resep

### Menambah layar biasa

Layar biasa menutupi seluruh layar, tanpa navbar.

1. Buat `src/app/tips.tsx`:

   ```tsx
   import { ScrollView } from 'react-native';

   import { Panel } from '@/components/panel';
   import { Text } from '@/components/text';
   import { page } from '@/lib/page';

   /** Screen "Tips": short saving tips. */
   export default function TipsScreen() {
     return (
       <ScrollView contentContainerStyle={page}>
         <Panel>
           <Text className="text-base text-ink">Catat pengeluaran begitu terjadi.</Text>
         </Panel>
       </ScrollView>
     );
   }
   ```

2. Beri judul di `src/app/_layout.tsx`, di samping layar lain:

   ```tsx
   <Stack.Screen name="tips" options={{ title: 'Tips' }} />
   ```

3. Buka dari layar lain. Alamatnya sama dengan nama file. Contohnya di `settings.tsx`:

   ```tsx
   <LinkRow href="/tips" icon="info" title="Tips" />
   ```

### Menambah tab

1. Buat filenya di `src/app/(tabs)/`, bukan di `src/app/`.
2. Tambahkan `Tabs.Screen` di `src/app/(tabs)/_layout.tsx`. Contek yang sudah ada.
3. Kalau perlu ikon baru, tambahkan di `PATHS` di `src/components/icon.tsx`. Caranya ada di komentar file itu.

Tombol (+) selalu di tengah. Lima tab atau lebih akan sempit di HP kecil.

### Menampilkan data di layar

Semua layar memakai pola yang sama: minta data dengan `api`, muat dengan `useApi`, dan tampilkan di dalam `Loaded`.

```tsx
export default function CategoriesScreen() {
  const state = useApi(useCallback(() => api('listCategories', {}), []));
  return <Loaded state={state}>{(categories) => <CategoryList categories={categories} />}</Loaded>;
}
```

Kalau permintaannya bergantung pada sesuatu, misalnya bulan, tulis di dalam kurung siku: `[month]`. Data dimuat ulang setiap kali isinya berubah.

Tombol yang menyimpan atau menghapus memakai `useAction`:

```tsx
const { busy, run } = useAction('Transaksi berulang gagal dihentikan');
const stop = (id: number) =>
  run(async () => {
    await api('deleteRecurring', { id });
    state.reload();
  });
```

### Menambah aksi di server

1. Tulis query di `src/server/queries.ts`. Parameter pertamanya `userId`, dan `where`-nya harus menyaring dengan `userId`. Kalau lupa, data akun lain ikut terbaca.
2. Tambahkan satu baris di `actions` di `src/server/actions.ts`: isi yang diterima, lalu query yang dijalankan.
3. Tambahkan pemeriksaannya di test `accounts` di `src/server/queries.test.ts`.

### Menambah kolom, contoh lengkap

Contoh ini menambah isian "Tempat" di transaksi. Langkahnya sama untuk kolom lain.

1. **Tabel.** Di `src/server/schema.ts`, di dalam `transactions`. Kolom baru harus punya `default`, karena transaksi lama belum punya isinya.

   ```ts
   place: text().notNull().default(''),
   ```

2. **Migrasi.** Jalankan:

   ```sh
   npm run db:generate -- --name transaction_place
   ```

   Buka file `.sql` baru di `src/server/migrations/`. Isinya harus `ALTER TABLE ... ADD COLUMN ...`. Kalau ada `DROP`, berhenti dan periksa lagi, karena data bisa hilang. Hentikan server, lalu jalankan `npm run db:migrate`.

3. **Aturan isian.** Di `transactionInput` di `src/lib/rules.ts`. Pakai `.optional()` supaya file cadangan lama tetap bisa diimpor.

   ```ts
   place: z.string().trim().max(50, 'Tempat maksimal 50 karakter').optional(),
   ```

4. **Pengambilan data.** Di `src/server/queries.ts`, tambahkan baris ini di `findTransactions` (untuk daftar) dan di `getTransaction` (untuk form ubah):

   ```ts
   place: transactions.place,
   ```

5. **Form.** Di `src/app/transaction.tsx`, tambahkan nilai awal di `defaultValues`:

   ```ts
   place: existing?.place ?? '',
   ```

   Lalu salin blok `Controller` milik catatan dan ganti `name="note"` menjadi `name="place"`. Ganti juga label dan `maxLength`-nya.

6. **Tampilan.** Di `src/app/(tabs)/history.tsx`:

   ```tsx
   detail={[item.note, item.place].filter(Boolean).join(' · ')}
   ```

7. **Test.** Di `src/server/queries.test.ts`:

   ```ts
   test('keeps the place of a transaction', async () => {
     await q.saveTransaction(ANI, {
       amount: 1_000,
       categoryId: await category(ANI, 'Makan'),
       date: '2026-10-05',
       note: '',
       place: 'Kantin',
     });
     expect((await q.findTransactions(ANI, { month: '2026-10' })).items).toMatchObject([{ place: 'Kantin' }]);
   });
   ```

8. Jalankan `npm run check`, lalu coba di browser.

Ekspor dan impor ikut otomatis. Transaksi berulang tidak: ia punya tabel sendiri (`recurring`), jadi "Tempat" hanya tersimpan di transaksi pertamanya.

### Memasang library

```sh
npx expo install nama-library
```

Jangan pakai `npm install`, karena versinya bisa tidak cocok dengan Expo SDK. Baca juga dokumentasinya: sebagian library tidak jalan di browser.

## Aturan supaya kode tetap rapi

- Layar tidak menulis SQL. Tambahkan aksi di server, lalu panggil dengan `api`.
- Kode yang dipakai di dua layar dipindahkan ke `src/components/`. Kalau hanya dipakai di satu layar, biarkan di file layarnya.
- Perhitungan ditaruh di `src/lib/` dan diberi test.
- Pakai `Text` dari `@/components/text`, bukan dari `react-native`. Kalau tidak, font-nya berbeda.
- Komentar di atas fungsi menjelaskan kegunaannya. Komentar di dalam kode menjelaskan alasannya, bukan mengulang isi kodenya.
- `npm run format` merapikan spasi dan baris secara otomatis.

## Jangan dilakukan

- **Jangan mengubah atau menghapus file `.sql` di `src/server/migrations/` yang sudah pernah jalan di Neon.** Buat migrasi baru. Kalau diubah, database online tidak ikut berubah.
- **Jangan menulis password atau alamat database di kode.** Tempatnya di `.env`, yang tidak ikut ke git.
- **Jangan memakai `Alert` dari React Native.** Di browser tidak muncul. Pakai `ask` atau `tell` dari `@/lib/dialog`.
- **Jangan menyimpan uang sebagai pecahan.** Selalu rupiah bulat.
- **Jangan memakai `toISOString()` untuk tanggal.** Pakai `today()` atau `toDateString()`. Kalau tidak, transaksi sebelum jam 7 pagi WIB tercatat di hari sebelumnya.
- **Jangan merangkai nama kelas Tailwind** seperti `` `bg-${warna}` ``. Tulis nama lengkapnya.

## Kalau ada masalah

| Gejala | Coba ini |
|---|---|
| Warna atau gaya tidak berubah | Hentikan server, lalu `npx expo start --clear` |
| Alamat layar baru ditolak `typecheck` | Jalankan `npx expo start` sekali. Daftar alamat dibuat saat server mulai |
| Semua layar menampilkan pesan gagal | Baca error di terminal server. Sering kali `npm run db:migrate` belum dijalankan |
| `db:migrate` gagal di laptop | Hentikan server dulu. Database di laptop hanya bisa dibuka satu program |
| Layar menampilkan data lama | Layarnya belum memakai `useApi` |
| Animasi tidak bergerak | Setelan "Hapus animasi" di HP sedang menyala |
| Layar merah berisi error | Baca baris pertama, lalu cari nama file dari folder `src/` di bawahnya |
| Semuanya rusak dan bingung | `git diff` menampilkan yang berubah sejak commit terakhir. `git restore nama-file` mengembalikan satu file, tetapi perubahan di file itu hilang |

## Dokumentasi resmi

- Expo, SDK 58: https://docs.expo.dev/versions/v58.0.0/
- Navigasi: https://docs.expo.dev/router/introduction/
- Drizzle dengan PostgreSQL: https://orm.drizzle.team/docs/get-started-postgresql
- Better Auth: https://www.better-auth.com/docs
- NativeWind: https://www.nativewind.dev/
- Zod: https://zod.dev/
