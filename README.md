# Dimsaku

Aplikasi pencatat keuangan pribadi yang dibuka lewat browser di iPhone, Android, dan PC. Perlu akun. Datanya dikunci di perangkat sebelum disimpan di server, jadi pengelolanya pun tidak bisa membacanya.

Ini versi online di cabang `online`, yang dipasang di Vercel. Versi Android tanpa akun dan tanpa internet ada di cabang `main`, dengan nama lamanya, Dompehku.

- [docs/kode.md](docs/kode.md): cara kerja kodenya
- [docs/erd.md](docs/erd.md): tabel di database
- [docs/online.md](docs/online.md): memasang di internet dengan Vercel dan Neon
- [docs/menambah-fitur.md](docs/menambah-fitur.md): langkah mengubah dan menambah fitur sendiri

## Fitur

- Catat, ubah, dan hapus pemasukan dan pengeluaran dalam rupiah bulat
- Transaksi berulang yang tercatat otomatis tiap bulan
- Histori per bulan dan pencarian di semua bulan
- Kategori bawaan dan buatan sendiri, bisa diganti nama dan dihapus
- Saldo dengan grafik 30 hari terakhir, ringkasan bulanan, dan grafik 6 bulan
- Anggaran bulanan per kategori dengan peringatan
- Login dengan email dan password. Pemilik bisa menambah akun, dan setiap akun punya catatan sendiri
- Catatan terkunci dengan kata kunci milik setiap orang, dan kode cadangan kalau lupa
- Tema terang, gelap, atau ikut sistem
- Tampilan HP dengan menu di bawah, dan tampilan PC dengan menu di kiri
- Bisa dipasang di layar utama HP atau PC seperti aplikasi biasa (PWA)
- Ekspor dan impor cadangan data, termasuk cadangan dari versi Android

## Menjalankan

Perlu Node.js. Salin `.env.example` menjadi `.env` dan isi, lalu:

```sh
npm install
npm run db:migrate
npx expo start --web
```

Buka http://localhost:8081. Halaman pertama butuh sekitar 20 detik. Tekan `Ctrl+C` untuk berhenti, dan hentikan juga sebelum menjalankan `db:migrate` lagi.

| Perintah | Fungsi |
|---|---|
| `npm run check` | Menjalankan `typecheck`, `lint`, dan `test` sekaligus |
| `npm run format` | Merapikan penulisan kode |
| `npm test` | Menjalankan semua test |
| `npm run typecheck` | Memeriksa tipe TypeScript |
| `npm run lint` | Memeriksa gaya dan kesalahan umum |
| `npm run db:generate` | Membuat migrasi setelah `src/server/schema.ts` berubah |
| `npm run db:migrate` | Menjalankan migrasi, di Neon kalau `DATABASE_URL` diisi, selain itu di laptop |

Pasang library baru dengan `npx expo install <nama>`, supaya versinya cocok dengan Expo SDK proyek ini.

Kalau `npm run typecheck` menolak alamat layar yang baru dibuat, jalankan `npx expo start` sekali. Daftar alamat layar dibuat ulang saat server mulai.

## Teknologi

| Kebutuhan | Library |
|---|---|
| Aplikasi | React Native Web, Expo SDK 58, TypeScript |
| Navigasi dan API | Expo Router |
| Database | PostgreSQL di Neon (PGlite di laptop) dan Drizzle ORM |
| Login | Better Auth |
| Form dan validasi | React Hook Form dan Zod |
| Tampilan | NativeWind (Tailwind), font Space Grotesk, gambar SVG (`react-native-svg`), animasi (`react-native-reanimated`) |
| Test | Jest |

Grafik dibuat dari komponen `View` biasa, tanpa library grafik.

## Struktur

```
src/app/          Layar. Setiap file adalah satu halaman.
  _layout.tsx       Intro, login, navigasi
  api/              Alamat yang dipanggil aplikasi: data dan login
  (tabs)/           Layar yang punya navbar
    _layout.tsx       Daftar tab
    index.tsx         Beranda
    history.tsx       Histori dan pencarian
    stats.tsx         Grafik 6 bulan
    settings.tsx      Ekspor, impor, keluar
  transaction.tsx   Tambah dan ubah transaksi
  budget.tsx        Anggaran bulanan
  recurring.tsx     Transaksi berulang
  categories.tsx    Daftar kategori
  category.tsx      Ganti nama dan hapus kategori
  accounts.tsx      Tambah akun dan ganti password, khusus pemilik
  about.tsx         Pembuat dan teknologi
src/server/       Tabel, SQL, aksi akun, dan login. Hanya berjalan di server.
src/components/   Komponen yang dipakai layar
src/hooks/        Memuat data dan menjalankan tombol
public/           Ikon dan nama untuk layar utama HP (PWA)
src/lib/          Catatan dan perhitungannya, penguncian, aturan isian, format, warna
```

Layar tidak menulis SQL dan tidak membuka database. Semua data diminta lewat `api()` di `src/lib/api.ts`. Cara kuncinya ada di [docs/kode.md](docs/kode.md#catatan-terkunci).

Sisa versi Android yang tidak dipakai lagi di cabang ini: `src/db/`, `drizzle/`, `__mocks__/`, `src/lib/app-lock.ts`, `src/lib/reminder.ts`, `src/components/app-lock.tsx`, dan `src/hooks/use-refresh.ts`.

## Data

Tabel dan kolomnya ada di [docs/erd.md](docs/erd.md).

### Mengubah database

1. Ubah `src/server/schema.ts`.
2. Jalankan `npm run db:generate`.
3. Baca file SQL baru di `src/server/migrations/`, pastikan data lama tidak hilang.

Ini hanya untuk akun dan tempat menyimpan. Bentuk catatannya diatur di `src/lib/rules.ts`, tanpa migrasi.

Jangan mengubah migrasi yang sudah pernah dijalankan di Neon. Buat migrasi baru.

### File cadangan

File JSON berisi `app`, `version`, `categories`, `transactions`, dan `recurring`. Impor memeriksa isinya dulu, lalu mengganti semua data sekaligus. Kalau gagal, data lama tetap utuh. File ini tidak dienkripsi.

## Perilaku yang perlu diketahui

- **Anggaran** berlaku sama untuk semua bulan. Mengubahnya juga mengubah perbandingan bulan lalu. Peringatan mulai di 80%.
- **Transaksi berulang** dicatat saat aplikasi dibuka, bukan di latar belakang. Bulan yang terlewat ikut diisi. Isinya belum bisa diubah: hentikan, lalu buat lagi.
- **Menghapus kategori** yang masih dipakai mengharuskan memilih penggantinya, jadi tidak ada transaksi yang hilang.
- **Kata kunci data** berbeda dari password masuk. Kalau kata kunci dan kode cadangannya sama-sama hilang, catatannya tidak bisa dibuka lagi. File ekspor yang disimpan sendiri masih bisa diimpor ke akun baru.
- **Tanpa internet** data tidak bisa dimuat atau disimpan. Aplikasi menampilkan pesan, dan isian form tidak hilang.

## Belum ada

Mencatat tanpa internet, menghapus akun, mengganti password sendiri, mengosongkan akun yang kata kunci dan kode cadangannya hilang, mengubah transaksi berulang, dan beberapa dompet. Kunci aplikasi dan pengingat harian hanya ada di versi Android.

## Pembuat

Dimas Kartiko Aji
