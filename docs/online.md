# Memasang Dimsaku di internet

Aplikasi dan servernya berjalan di Vercel, datanya di Neon. Keduanya punya paket gratis.

Jangan pernah mengirim password, isi `.env`, atau alamat database ke siapa pun, termasuk lewat chat.

## Sekali di awal

1. Buat akun di https://vercel.com dengan paket **Hobby**.
2. Impor repo `dimsaku` dari GitHub sebagai proyek baru bernama `dimsaku`. Vercel langsung memasang cabang `main`. Itu versi Android, jadi abaikan kalau gagal.
3. Buka **Settings**, **Environments**, **Production**, **Branch Tracking**. Ganti cabangnya ke `online`, lalu **Save**.
4. Buka **Storage**, dan tambahkan **Neon**:
   - Region: **Singapore**
   - Plan: **Free**
   - Auth dan Realtime: **mati**, karena login dibuat sendiri
   - Credential Types: jangan pilih **OIDC tokens**, karena migrasi tidak bisa jalan dengannya
   - Hubungkan ke proyek `dimsaku`, hanya untuk **Production**

   Alamat database langsung masuk ke pengaturan proyek. Tidak perlu disalin.
5. Di **Settings**, **Environment Variables**, tambahkan tiga nilai ini sebagai **Secret**, hanya untuk **Production**:

   | Nama | Isi |
   |---|---|
   | `BETTER_AUTH_SECRET` | Teks acak yang panjang, minimal 32 huruf |
   | `LOGIN_EMAIL` | Email pemilik. Akun lain ditambahkan di aplikasi, lewat **Pengaturan**, **Tambah akun** |
   | `LOGIN_PASSWORD` | Password baru yang panjang. Jangan pakai yang sama dengan di laptop |

   Perintah PowerShell ini membuat teks acak dan langsung menyalinnya, tanpa menampilkannya:

   ```powershell
   node -e "process.stdout.write(require('crypto').randomBytes(32).toString('base64'))" | Set-Clipboard
   ```

6. Buka **Deployments**, **Create Deployment**, isi `online`. Vercel memasangnya dan membuat tabel di Neon.

## Setiap memasang versi baru

Push ke cabang `online`. Vercel memasangnya sendiri. Push ke cabang lain tidak mengubah situsnya.

Repo ini publik, jadi pastikan tidak ada `.env` atau file hasil ekspor yang ikut di-commit.

Migrasi database berjalan otomatis sebelum build (`buildCommand` di `vercel.json`). Kalau migrasi gagal, versi lama tetap dipakai. Sebelum memasang versi dengan migrasi baru, ekspor dulu datanya dari **Pengaturan**.

## Kalau ada masalah

| Masalah | Yang dicek |
|---|---|
| Build gagal dengan `DATABASE_URL is not set in Vercel` | Neon belum terhubung ke proyek, atau yang dipasang bukan cabang `online` |
| Tidak bisa masuk | `LOGIN_EMAIL` dan `LOGIN_PASSWORD`. Setelah diubah, pasang ulang lewat **Redeploy** di halaman **Deployments** |
| Semua layar gagal memuat | **Logs** di halaman proyek Vercel |
| Pertama dibuka agak lama | Wajar. Neon gratis tidur setelah 5 menit tidak dipakai |
