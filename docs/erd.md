# ERD database online

Sumbernya `src/server/schema.ts`. Kalau tabel di sana berubah, perbarui juga diagram ini.

```mermaid
erDiagram
  user ||--o{ session : "login di"
  user ||--o{ account : "punya password"
  user ||--o{ categories : memiliki
  user ||--o{ transactions : memiliki
  user ||--o{ recurring : memiliki
  categories ||--o{ transactions : mengelompokkan
  categories ||--o{ recurring : mengelompokkan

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
  categories {
    integer id PK
    text userId FK
    text name
    text type "income atau expense"
    bigint budget "batas per bulan, boleh kosong"
  }
  transactions {
    integer id PK
    text userId FK
    integer categoryId FK
    bigint amount "rupiah, lebih dari 0"
    text date "YYYY-MM-DD"
    text note
  }
  recurring {
    integer id PK
    text userId FK
    integer categoryId FK
    bigint amount "rupiah, lebih dari 0"
    text note
    integer day "tanggal dalam bulan"
    text nextDate "pencatatan berikutnya"
  }
```

## Aturan yang dijaga database

- Menghapus `user` ikut menghapus semua miliknya.
- `transactions` dan `recurring` menunjuk kategori lewat pasangan `(userId, categoryId)`, jadi kategori milik akun lain ditolak.
- Kategori yang masih dipakai tidak bisa dihapus.
- Nama kategori unik untuk setiap akun dan jenis.
- Jenis transaksi tidak disimpan di `transactions`, karena selalu mengikuti kategorinya.

## Yang tidak ada di diagram

- `rateLimit` menghitung percobaan masuk, dan `verification` dibutuhkan Better Auth. Keduanya tidak terhubung ke tabel lain.
- `account` juga punya kolom untuk login lewat layanan lain seperti Google (`accessToken`, `refreshToken`, dan sejenisnya). Kolom itu kosong selama login memakai password.
