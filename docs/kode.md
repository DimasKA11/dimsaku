# Dokumentasi kode Dimsaku

Penjelasan cara kerja kodenya. Cara memasang, daftar perintah, dan kolom database ada di [README](../README.md). Langkah menambah fitur sendiri ada di [menambah-fitur.md](menambah-fitur.md).

Dokumen ini untuk versi online di cabang `online`. Versi Android dengan SQLite dijelaskan di dokumen yang sama di cabang `main`.

## Gambaran besar

Catatan keuangan dihitung di perangkat. Server hanya menyimpannya dalam keadaan terkunci, dan tidak punya kuncinya.

```
Layar (src/app)
  ├─ useApi dan useAction (src/hooks)    memuat data, menjalankan tombol
  │    └─ api() (src/lib/api.ts)         satu-satunya cara layar mengambil dan mengubah data
  │         ├─ src/lib/records.ts            catatan: saldo, pencarian, kategori. Berjalan di perangkat
  │         │    └─ src/lib/vault.ts             membuka dan mengunci catatan, memakai src/lib/crypto.ts
  │         └─ src/lib/request.ts            POST /api/data { action, input }
  │              └─ src/app/api/data+api.ts       menolak yang belum login, mengambil id akun dari sesi
  │                   └─ src/server/actions.ts        daftar aksi server, memeriksa isi permintaan
  │                        └─ src/server/vaults.ts        menyimpan catatan yang terkunci
  │                             └─ src/server/db.ts           Neon kalau DATABASE_URL diisi, selain itu PGlite
  ├─ Komponen (src/components)           bagian tampilan yang dipakai ulang
  └─ Logika (src/lib)                    aturan isian, format, perhitungan, warna
```

Aturan yang dijaga:

- Layar dan komponen tidak menulis SQL. Dari `src/server` mereka hanya boleh mengambil tipe, dengan `import type`. Tanpa kata `type`, kode server ikut terkirim ke browser.
- Fungsi di `format.ts` dan `summary.ts` tidak menyentuh database atau layar, jadi mudah dites.
- Uang selalu bilangan bulat rupiah. Format `Rp 15.000` hanya dibuat saat ditampilkan.
- Tanggal disimpan sebagai teks `YYYY-MM-DD`, bulan sebagai `YYYY-MM`. Teks seperti ini bisa langsung diurutkan dan dibandingkan.

## Server dan login

- **Login** ada di `src/server/auth.ts` (Better Auth, email dan password). Alamatnya `/api/auth/...`. Halamannya `src/components/login.tsx`.
- **Password dicek ke database**, tersimpan dalam bentuk hash. Tidak ada pendaftaran.
- **Akun pemilik** dari `LOGIN_EMAIL` dan `LOGIN_PASSWORD` di `.env`, dibuat saat pertama kali masuk, karena database yang kosong belum punya siapa pun yang bisa menambah akun. Kalau lupa passwordnya, ganti isi `.env`, lalu masuk dengan yang baru.
- **Akun lain** ditambahkan pemilik di **Pengaturan**, **Tambah akun**. Password yang lupa diganti di sana juga. Aksinya ditandai `ownerOnly` di `actions.ts`, jadi akun lain ditolak server walau alamatnya dibuka langsung.
- **Percobaan masuk dibatasi** 5 kali per menit saat online. Di laptop tidak dibatasi.
- **Tabelnya** digambar di [erd.md](erd.md).
- **Id akun tidak pernah diambil dari isi permintaan.** Kalau diambil dari sana, siapa pun bisa meminta data orang lain.
- **Query baru** harus punya parameter `userId` dan ikut diperiksa di test `accounts` di `server.test.ts`.
- **Aturan isian** ada di `src/lib/rules.ts`, dipakai oleh form. Server tidak bisa memeriksa isi catatan, karena terkunci.

## Catatan terkunci

Semua catatan satu akun disimpan sebagai satu teks terkunci di tabel `vault`. Pemilik database, termasuk admin, hanya melihat teks acak.

1. **Kunci data** adalah angka acak yang dibuat di perangkat. Catatan dikunci dengannya (AES-GCM 256).
2. Kunci data itu sendiri dikunci dua kali: dengan **kata kunci** dan dengan **kode cadangan**. Keduanya diperlambat dengan PBKDF2, 600.000 putaran, supaya susah ditebak dari salinan database.
3. Server menyimpan ketiga hasil kuncian itu. Kata kunci dan kode cadangan tidak pernah dikirim.
4. Perangkat mengingat kunci data di IndexedDB dalam bentuk yang tidak bisa dibaca kembali. **Keluar** menghapusnya.

`VaultGate` menahan semua layar sampai catatan terbuka. Kemungkinannya: akun baru membuat kata kunci, perangkat baru memasukkannya, dan yang lupa memakai kode cadangan untuk membuat kata kunci baru.

**Membaca.** Setiap `api()` bertanya ke server apakah ada versi yang lebih baru. Kalau tidak ada, catatan di memori dipakai.

**Menyimpan.** Seluruh catatan dikunci dan dikirim, lengkap dengan versi yang menjadi dasarnya. Kalau perangkat lain sudah menyimpan lebih dulu, server menolak. Aplikasi lalu mengambil versi terbaru dan mengulang perubahannya, jadi tidak ada yang tertimpa. Kalau perubahannya gagal di tengah, tidak ada yang dikirim.

**Batasnya:**

- Kata kunci dan kode cadangan sama-sama hilang berarti catatan tidak bisa dibuka lagi. Admin hanya bisa mengganti password masuk.
- Yang masih terlihat di database: email, waktu masuk, dan ukuran catatan.
- Orang yang memasang kode aplikasi bisa mengubahnya untuk mengambil kata kunci. Kunci ini melindungi isi database, bukan dari pembuat aplikasi yang berniat jahat.
- Satu akun muat sekitar 30.000 transaksi, karena Vercel menolak kiriman di atas 4,5 MB.
- Browser hanya mengizinkan penguncian di HTTPS dan `localhost`.

**Catatan lama** yang belum terkunci diambil dengan `getOldRecords` saat kata kunci pertama kali dibuat. Server menyimpan versi terkuncinya dan menghapus yang lama dalam satu transaksi database. Kalau semua akun sudah pindah, tabel `categories`, `transactions`, dan `recurring` boleh dihapus.

## Saat aplikasi dibuka

Semuanya terjadi di `src/app/_layout.tsx`:

1. Font Space Grotesk dimuat. Kalau gagal, aplikasi tetap jalan dengan font bawaan perangkat.
2. `Intro` tampil sekitar 2 detik, atau sampai diketuk. Di belakangnya, sesi login diperiksa ke server.
3. Tanpa sesi, `Login` yang tampil. Kalau server tidak bisa dihubungi, muncul pesan dan tombol **Coba lagi**.
   Hanya pengecekan pertama yang boleh mengosongkan layar. Sesi dicek ulang setiap kali jendela kembali aktif, dan isian yang belum disimpan tidak boleh hilang karenanya.
4. Dengan sesi, `VaultGate` membuka catatan, atau meminta kata kunci.
5. Setelah terbuka, `Stack` dari Expo Router menampilkan layar sesuai alamatnya.

Kalau sesi berakhir saat aplikasi dipakai, server menjawab 401. `api()` lalu meminta sesi diperiksa ulang, dan halaman login muncul sendiri.

`unstable_settings` membuat beranda selalu ada di bawah layar yang dibuka langsung lewat alamatnya. Tanpa itu, tombol kembali tidak muncul.

## Navigasi

Nama file di `src/app/` menjadi alamat layar. Ada dua kelompok:

- **Tab**, di `src/app/(tabs)/`: Beranda, Histori, Grafik, dan Pengaturan. Navbar terlihat di sini. Tanda kurung berarti nama foldernya tidak ikut masuk ke alamat, jadi `(tabs)/history.tsx` beralamat `/history`.
- **Layar penuh**, langsung di `src/app/`: form transaksi, anggaran, kategori, transaksi berulang, dan Tentang. Layar ini menutupi navbar, supaya navbar tidak terpencet waktu mengetik.

Di layar selebar 1024 piksel atau lebih, `SideBar` menggantikan `TabBar`. Batasnya ada di `src/hooks/use-wide.ts`.

`TabBar` menggambar navbar. Judul dan ikon tab diambil dari `(tabs)/_layout.tsx`, dan tombol (+) disisipkan di tengah.

## Alur: menyimpan transaksi

1. Tombol **(+)** membuka `transaction.tsx`. Kalau alamatnya membawa `id`, layar yang sama dipakai untuk mengubah, dan data lama diminta dengan aksi `getTransaction`.
2. React Hook Form menyimpan isi form. `AmountInput` membuang semua selain angka dan memberikan `number`.
3. **Simpan** memeriksa isi form dengan skema Zod `transactionInput`. Kalau salah, pesannya tampil di bawah isian.
4. Kalau benar, `onValid` menjalankan aksi `saveTransaction`. Catatan dikunci, lalu dikirim ke server. Ada `id` berarti ubah, tanpa `id` berarti tambah.
5. `router.back()` kembali ke layar sebelumnya. Hook `useApi` di layar itu memuat ulang datanya.
6. Kalau gagal, muncul pesan dan isian form tetap ada, jadi bisa dicoba lagi.

`useAction` menolak ketukan kedua selama ketukan pertama belum selesai, jadi satu transaksi tidak tersimpan dua kali. Penandanya memakai `useRef`, bukan state, karena dua ketukan cepat bisa masuk sebelum layar digambar ulang.

Jenis transaksi tidak disimpan di transaksinya. Jenisnya selalu mengikuti kategori, jadi keduanya tidak mungkin berbeda.

## Alur: transaksi berulang

1. Kalau **Ulangi tiap bulan** menyala, `saveRecurring` menyimpan transaksinya sekaligus satu aturan di daftar `recurring`.
2. `firstRepeat` menentukan tanggal berikutnya, selalu setelah hari ini. Tanggal yang sudah lewat tidak diisi mundur.
3. Aksi `home`, `history`, dan `stats` menjalankan `addDueRecurring` sebelum mengambil data. Fungsi ini mencatat semua yang sudah jatuh tempo, termasuk bulan-bulan saat aplikasi tidak dibuka. `nextDate` ikut maju dalam penyimpanan yang sama, jadi tidak ada yang tercatat dua kali.

Tanggal aslinya disimpan di `day`. Karena itu tanggal 31 menjadi 28 di bulan Februari, lalu kembali ke 31 di bulan Maret.

Tidak ada proses di latar belakang. Kalau aplikasi tidak dibuka, transaksinya baru tercatat saat dibuka lagi, dengan tanggal yang benar.

## `src/server`

| File | Isi |
|---|---|
| `schema.ts` | Bentuk tabel. Sumber untuk membuat migrasi |
| `migrations/` | File SQL yang membuat dan mengubah tabel |
| `db.ts` | Membuka database dan mengekspor `db` |
| `vaults.ts` | Menyimpan dan mengambil catatan yang terkunci |
| `actions.ts` | Aksi yang bisa diminta aplikasi, dengan isi permintaan yang diterima |
| `auth.ts` | Login |
| `accounts.ts` | Menambah akun dan mengganti password, khusus pemilik |

## `src/lib/records.ts`

Semua yang bisa dilakukan dengan catatan. Fungsinya bekerja pada daftar biasa di memori, dan parameter pertamanya selalu `records`. Kalau sebuah aksi mengubah isinya, `vault.ts` menyimpannya.

| Aksi | Kegunaan |
|---|---|
| `home` | Isi beranda: saldo, garis saldo 30 hari, total per kategori, dan 5 transaksi terakhir. Kategori beranggaran ikut muncul walau totalnya 0 |
| `history` | Isi tab Histori. Semua saringan boleh dikosongkan. `text` mencari di catatan, nama kategori, dan nominal yang persis sama. Tanpa `month`, daftarnya paling banyak 100 terbaru, tetapi jumlah dan totalnya mencakup semua hasil |
| `stats` | Pemasukan dan pengeluaran 6 bulan. Bulan kosong diisi 0 |
| `getTransaction`, `saveTransaction`, `deleteTransaction` | Satu transaksi. Simpan dengan `id` berarti ubah |
| `listRecurring`, `saveRecurring`, `deleteRecurring` | Aturan pengulangan. Menghapusnya tidak menghapus transaksi yang sudah tercatat |
| `listCategories`, `countCategoryUse` | Kategori, dan berapa yang memakainya |
| `addCategory` | Tambah kategori dan mengembalikan `id`. Nama yang sudah ada dipakai lagi, besar kecil huruf diabaikan |
| `renameCategory` | Ganti nama. Mengembalikan `false` kalau nama sudah dipakai |
| `deleteCategory` | Memindahkan pemakainya ke `moveTo`, lalu menghapus. Tanpa `moveTo`, kategori yang masih dipakai tidak bisa dihapus |
| `saveBudgets` | Simpan anggaran. Nilai 0 menghapus batas |
| `createBackup`, `restoreBackup` | Ekspor semua, dan mengganti semua. File yang rusak tidak mengubah apa pun |

## `src/lib`

**`api.ts`** berisi `api(aksi, isi)`, satu-satunya cara layar meminta data. Aksi catatan ada di `records.ts` dan berjalan di perangkat. Aksi akun ada di `src/server/actions.ts` dan dikirim lewat `request.ts`. Nama, isi, dan jawabannya diperiksa TypeScript. Kalau gagal, ia melempar error dengan pesan yang siap ditampilkan.

**`rules.ts`** berisi aturan isian (`transactionInput`), pemeriksaan file cadangan (`parseBackup`), dan `firstRepeat`, tanggal pengulangan pertama.

**`page.ts`** berisi `page`, gaya isi semua layar. Lebarnya paling besar 720 piksel dan di tengah, supaya tidak melebar di PC. Layar baru harus memakainya: `<ScrollView contentContainerStyle={page}>`.

**`dialog.ts`** berisi `ask` (Ya atau Tidak) dan `tell` (pesan). Jangan pakai `Alert` dari React Native, karena di browser tidak melakukan apa-apa.

**`format.ts`** mengubah data menjadi teks, dan sebaliknya.

| Fungsi | Contoh |
|---|---|
| `formatRupiah(15000)` | `Rp 15.000` |
| `formatCompact(1500000)` | `1,5 jt`, untuk sumbu grafik |
| `formatMonth('2026-12')` | `Desember 2026` |
| `formatMonthShort('2026-12')` | `Des` |
| `formatDate('2026-12-24')` | `24 Des 2026` |
| `formatDay('2026-12-24')` | `Hari ini`, `Kemarin`, atau nama hari dan tanggal. Tahun ditulis kalau bukan tahun ini |
| `today()`, `currentMonth()` | `2026-12-24`, `2026-12` |
| `toDateString(date)` | `Date` menjadi `2026-12-24` |
| `parseDate('2026-12-24')` | Teks menjadi `Date` |
| `shiftMonth('2026-12', 1)` | `2027-01` |
| `shiftDay('2026-12-31', 1)` | `2027-01-01` |
| `dayInMonth('2027-02', 31)` | `2027-02-28` |

Pakai `today` atau `toDateString`, jangan `toISOString()`. `toISOString()` memakai waktu UTC, jadi transaksi sebelum jam 7 pagi WIB akan tercatat di hari sebelumnya.

**`summary.ts`** berisi perhitungan: `budgetStatus` (`ok`, `near` mulai 80%, `over` kalau lewat), `groupByDay` untuk daftar per hari, dan `niceMax` untuk angka teratas sumbu grafik.

**`theme.ts`** menyimpan pilihan tema di perangkat dan memasangnya di halaman. **`colors.js`** berisi nama semua warna, sedangkan nilainya ada di `src/global.css`. **`header.ts`** berisi gaya bagian atas layar.

## `src/hooks`

**`useApi(load)`** menjalankan `load` setiap kali layar tampil dan setiap kali aplikasi kembali dibuka. Jawaban yang datang terlambat, misalnya untuk bulan yang sudah diganti, diabaikan. Hasilnya diberikan ke komponen `Loaded`.

**`useAction(pesanGagal)`** menjalankan perintah sebuah tombol, satu per satu, dan menampilkan pesan kalau gagal.

## `src/components`

| Komponen | Kegunaan |
|---|---|
| `AmountInput` | Isian rupiah dengan titik ribuan. File ini juga mengekspor `inputClass`, gaya isian yang dipakai bersama |
| `BalanceCard` | Saldo, perubahannya dalam 30 hari, dan garis saldonya. Hijau kalau naik, merah muda kalau turun |
| `BottomBar` | Tempat tombol utama di bawah layar |
| `Button` | Tombol yang mengecil sedikit saat ditekan, dengan variasi `primary`, `secondary`, dan `danger` |
| `CategoryIcon` | Kotak berisi ikon, atau huruf pertama untuk kategori buatan sendiri |
| `CategoryPicker` | Pilihan kategori berbentuk kotak, dipakai di form transaksi dan hapus kategori |
| `CategorySpending` | Baris kategori dengan batang anggaran |
| `DateField` | Isian tanggal dengan pemilih tanggal bawaan browser |
| `GrowingBar` | Batang yang tumbuh dari nol, dipakai di anggaran dan grafik |
| `Icon` | Ikon standar Google (Material Symbols). Menambah ikon: lihat komentar di filenya |
| `Intro` | Pembuka saat aplikasi dinyalakan |
| `Loaded` | Menampilkan data dari `useApi`, atau tanda memuat, atau pesan gagal dengan tombol **Coba lagi** |
| `Login` | Halaman masuk |
| `Logo` | Logo aplikasi, dipakai di intro, halaman masuk, Tentang, dan daftar kosong |
| `MonthChart` | Grafik batang per bulan |
| `MonthSwitcher` | Nama bulan di antara tombol sebelumnya dan berikutnya |
| `Panel` | Kartu dengan garis tepi tipis |
| `SideBar` | Menu di kiri untuk PC |
| `Toggle` | Sakelar dengan warna aplikasi |
| `TabBar` | Navbar di bawah untuk HP |
| `TransactionRow` | Satu baris transaksi, dipakai di beranda dan Histori |
| `VaultGate` | Layar kata kunci: membuat, memasukkan, dan kode cadangan |
| `Text` | Teks dengan font aplikasi. Pakai ini, bukan `Text` dari React Native |

## Tampilan

Gaya ditulis sebagai kelas Tailwind di `className`, yang diterjemahkan NativeWind ke gaya React Native. Tulis nama kelas secara utuh. Kelas yang dirangkai seperti `` `bg-${warna}-600` `` tidak akan ditemukan saat build.

Temanya seperti aplikasi crypto: hijau, garis saldo seperti grafik harga, dan huruf Space Grotesk. Ada tema gelap dan terang. Nilai warna keduanya ada di `src/global.css`, dan namanya di `src/lib/colors.js`, yang dibaca oleh `tailwind.config.js`:

| Nama | Dipakai untuk |
|---|---|
| `screen`, `card`, `line` | Latar layar, latar kartu, garis tepi |
| `wash` | Baris yang ditunjuk mouse dan bulan yang dipilih |
| `idle` | Sakelar mati dan batang tanpa anggaran |
| `ink`, `muted` | Teks utama, teks tambahan |
| `gain` | Hijau: tombol utama dan pemasukan |
| `loss` | Merah muda: pengeluaran, hapus, dan anggaran yang lewat |
| `warn` | Kuning: anggaran hampir habis |

- Pasangan hijau dan merah muda di grafik (`gain.mark` dan `loss.mark`) sudah diperiksa supaya bisa dibedakan orang buta warna. Periksa lagi kalau warnanya diganti.
- Teks di atas tombol berwarna memakai `text-screen`: gelap di tema gelap, terang di tema terang, jadi selalu terbaca.
- Tema dipilih di Pengaturan: terang, gelap, atau ikut sistem. `src/app/+html.tsx` memasangnya sebelum halaman digambar, supaya layar terang tidak diawali kedipan gelap.
- Transparansi seperti `bg-line/40` tidak jalan untuk warna tema. Buat nama warna baru, seperti `wash`.
- Warna latar juga ditulis di `app.json` (layar awal dan ikon Android), `public/manifest.json`, `src/app/+html.tsx`, dan `src/lib/theme.ts` (warna status bar). Ganti juga di sana kalau `screen` diubah.
- Logo aslinya ada di `assets/logo.svg`: huruf D dari dua bilah tajam dengan koin di tengahnya. Ikon PNG di `assets/images/` dan `public/`, serta komponen `Logo` memakai bentuk yang sama, jadi harus ikut diubah kalau logonya diganti.
- Animasi memakai `react-native-reanimated` dengan gaya seperti CSS (`animationName`, `transitionProperty`). Animasi yang terus berulang ada di titik hari ini di `BalanceCard`.
- Beranda tetap terpasang di bawah layar lain, jadi `BalanceCard` menghentikan animasinya saat layar lain dibuka supaya hemat baterai.
- Animasi berulang, batang, dan intro tidak bergerak kalau HP diatur untuk mengurangi animasi. Intro tetap tampil, tetapi diam.
- Tebal huruf diatur dengan `font-body`, `font-strong`, dan `font-heavy`. Kelas `font-bold` tidak dipakai, karena Android perlu satu file font untuk setiap ketebalan.
- Bagian yang tidak membaca kelas Tailwind, seperti navigasi, sakelar, dan ikon, mengimpor warna dari `colors.js`.

## Test

Test ada di samping file yang dites, dengan akhiran `.test.ts`. Ada dua kelompok, diatur di `package.json`:

- `server` menguji penguncian dan aksi server dengan PGlite, yaitu Postgres sungguhan yang berjalan di laptop. Termasuk: isi database tidak terbaca, dua perangkat menyimpan bersamaan, catatan lama pindah, dan satu akun tidak bisa menyentuh milik akun lain.
- `app` menguji `src/lib`, termasuk semua perhitungan di `records.ts`, ditambah sisa kode versi Android di `src/db`.

Layar belum punya test otomatis.

## Konfigurasi

| File | Kegunaan |
|---|---|
| `app.json` | Nama, ikon, dan plugin Expo |
| `public/manifest.json` | Nama, ikon, dan warna saat aplikasi dipasang di layar utama (PWA). Dipanggil dari `src/app/+html.tsx` |
| `vercel.json`, `api/index.ts` | Cara Vercel membuat dan menjalankan aplikasi. Lihat [online.md](online.md) |
| `.vercelignore` | Daftar file yang boleh diunggah ke Vercel |
| `babel.config.js` | Menyalakan NativeWind dan membuat file `.sql` bisa di-import |
| `metro.config.js` | Mengenalkan `.sql` dan `global.css` ke Metro |
| `.env` | Alamat database dan rahasia login. Tidak ikut ke git, contohnya di `.env.example` |
| `drizzle.config.ts` | Lokasi skema dan migrasi |
| `tailwind.config.js` | Font tema, serta file mana yang dicari kelas Tailwind-nya. Nama warnanya dari `src/lib/colors.js` |
| `.prettierrc.json` | Gaya penulisan untuk `npm run format` |
