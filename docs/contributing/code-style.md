# Code Style

## TypeScript dan React

Ikuti pola modul sekitar perubahan. Gunakan tipe eksplisit untuk kontrak lintas modul, validasi body di server, dan beri nama satuan pengukuran pada field atau dokumentasinya. Gunakan App Router dan pertahankan pemisahan antara inferensi browser dan penulisan server.

## Pemeriksaan

Jalankan `npm run lint`. Jalankan `npm run build` bila dependensi dan konfigurasi lokal tersedia. Saat skema berubah, generate client dari `prisma/schema.prisma`.

Repo ini belum memiliki pipeline Python. Jika kontribusi menambahkan kode Python, sertakan cara memasang lingkungan, aturan lint, dan cara menjalankan uji bersama perubahan tersebut.
