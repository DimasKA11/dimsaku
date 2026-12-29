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
| Ambil atau ubah catatan, dan perhitungannya | `src/lib/records.ts` |
| Layar kata kunci | `src/components/vault-gate.tsx` |
| Akun | `src/server/accounts.ts`, lalu `src/server/actions.ts` |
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

### Menambah aksi

Aksi yang memakai catatan, misalnya transaksi atau kategori:

1. Tambahkan fungsi di `recordActions` di `src/lib/records.ts`. Parameter pertamanya `records`, yang boleh langsung diubah. Penyimpanannya otomatis.
2. Tambahkan test-nya di `src/lib/records.test.ts`.
3. Panggil dari layar dengan `api('namaAksi', { ... })`.

Aksi di server hanya untuk akun, karena server tidak bisa membaca catatan. Tambahkan di `src/server/actions.ts`. Setiap query harus disaring dengan `userId`. Kalau lupa, akun lain ikut tersentuh.

### Menambah isian, contoh lengkap

Contoh ini menambah isian "Tempat" di transaksi. Tidak perlu migrasi, karena database hanya menyimpan teks terkunci.

1. **Aturan isian.** Di `transactionInput` di `src/lib/rules.ts`. Harus `.optional()`, karena transaksi dan file cadangan yang lama belum punya isinya.

   ```ts
   place: z.string().trim().max(50, 'Tempat maksimal 50 karakter').optional(),
   ```

2. **Form.** Di `src/app/transaction.tsx`, tambahkan nilai awal di `defaultValues`:

   ```ts
   place: existing?.place ?? '',
   ```

   Lalu salin blok `Controller` milik catatan dan ganti `name="note"` menjadi `name="place"`. Ganti juga label dan `maxLength`-nya.

3. **Tampilan.** Di `src/app/(tabs)/history.tsx`:

   ```tsx
   detail={[item.note, item.place].filter(Boolean).join(' · ')}
   ```

4. **Test.** Di `src/lib/records.test.ts`:

   ```ts
   test('keeps the place of a transaction', () => {
     const values = { amount: 1_000, categoryId: category('Makan'), date: '2026-10-05', note: '', place: 'Kantin' };
     act.saveTransaction(records, { values });
     const { items } = act.history(records, { month: '2026-10', today: '2026-10-05' });
     expect(items).toMatchObject([{ place: 'Kantin' }]);
   });
   ```

5. Jalankan `npm run check`, lalu coba di browser.

Ekspor dan impor ikut otomatis. Transaksi berulang yang dicatat bulan berikutnya tidak: tambahkan juga di `addDueRecurring` kalau perlu.

### Memasang library

```sh
npx expo install nama-library
```

Jangan pakai `npm install`, karena versinya bisa tidak cocok dengan Expo SDK. Baca juga dokumentasinya: sebagian library tidak jalan di browser.

## Aturan supaya kode tetap rapi

- Layar tidak menghitung sendiri. Tambahkan aksi di `records.ts`, lalu panggil dengan `api`.
- Kode yang dipakai di dua layar dipindahkan ke `src/components/`. Kalau hanya dipakai di satu layar, biarkan di file layarnya.
- Perhitungan ditaruh di `src/lib/` dan diberi test.
- Pakai `Text` dari `@/components/text`, bukan dari `react-native`. Kalau tidak, font-nya berbeda.
- Komentar di atas fungsi menjelaskan kegunaannya. Komentar di dalam kode menjelaskan alasannya, bukan mengulang isi kodenya.
- `npm run format` merapikan spasi dan baris secara otomatis.

## Jangan dilakukan

- **Jangan mengubah atau menghapus file `.sql` di `src/server/migrations/` yang sudah pernah jalan di Neon.** Buat migrasi baru. Kalau diubah, database online tidak ikut berubah.
- **Jangan menulis password atau alamat database di kode.** Tempatnya di `.env`, yang tidak ikut ke git.
- **Jangan memakai `Alert` dari React Native.** Di browser tidak muncul. Pakai `ask` atau `tell` dari `@/lib/dialog`.
- **Jangan mengirim catatan yang belum dikunci ke server**, dan jangan menulis isinya di log server.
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
