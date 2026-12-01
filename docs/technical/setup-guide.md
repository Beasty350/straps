# Setup Guide

Jalankan perintah dari root repo. Siapkan Node.js sesuai batas versi dependensi terpasang, npm, dan Docker Compose untuk database lokal. Runtime aplikasi dan skrip aktif memakai JavaScript atau TypeScript. Checkout ini belum memuat lingkungan Python.

1. Jalankan `docker compose up -d straps_postgres straps_mongo`.
2. Buat akun database aplikasi dan konfigurasi `.env` mengikuti [Deployment](deployment.md#environment-variables). Gunakan host lokal untuk aplikasi yang berjalan di luar Compose.
3. Pasang dependensi dan siapkan skema database pengembangan.

```bash
npm ci
npm install --no-save --package-lock=false mongodb
npx prisma generate
npx prisma db push
npx prisma db seed
npm run dev
```

Langkah instalasi MongoDB tambahan diperlukan karena driver dipakai kode dan belum tercantum di manifest. Seed bersifat opsional untuk data lokal. Buka aplikasi di `http://localhost:3000`. Untuk kegagalan build atau koneksi lihat [Troubleshooting](troubleshooting.md).
