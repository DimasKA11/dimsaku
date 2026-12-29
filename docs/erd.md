# ERD database online

Sumbernya `src/server/schema.ts`. Kalau tabel di sana berubah, perbarui juga diagram ini.

```mermaid
erDiagram
  user ||--o{ session : "login di"
  user ||--o{ account : "punya password"
  user ||--o| vault : "catatan terkunci"

  user {
    text id PK
    text name
    text email UK
    boolean emailVerified
    text image "boleh kosong"
    timestamptz createdAt
    timestamptz updatedAt
  }
  session {
    text id PK
    text userId FK
    text token UK
    timestamptz expiresAt
    text ipAddress "boleh kosong"
    text userAgent "boleh kosong"
    timestamptz createdAt
    timestamptz updatedAt
  }
  account {
    text id PK
    text userId FK
    text providerId "credential untuk login password"
    text accountId
    text password "hash, bukan password asli"
    timestamptz createdAt
    timestamptz updatedAt
  }
  vault {
    text userId PK, FK
    uuid version "baru setiap kali disimpan"
    text keys "kunci data, terkunci"
    text data "semua catatan, terkunci"
  }
```

## Aturan yang dijaga database

- Menghapus `user` ikut menghapus semua miliknya.
- Satu akun punya paling banyak satu `vault`.
- Catatan hanya bisa disimpan di atas versi terbaru, jadi perangkat dengan versi lama tidak menimpa yang baru.

## Yang tidak ada di diagram

- Isi `data`: kategori, transaksi, dan transaksi berulang. Bentuknya ada di `Records` di `src/lib/records.ts`. Cara kuncinya ada di [kode.md](kode.md#catatan-terkunci).
- `categories`, `transactions`, dan `recurring` adalah tabel dari sebelum ada kunci. Isinya terhapus saat akunnya membuat kata kunci, dan tabelnya boleh dihapus setelah semua akun pindah.
- `rateLimit` menghitung percobaan masuk, dan `verification` dibutuhkan Better Auth. Keduanya tidak terhubung ke tabel lain.
- `account` juga punya kolom untuk login lewat layanan lain seperti Google (`accessToken`, `refreshToken`, dan sejenisnya). Kolom itu kosong selama login memakai password.
