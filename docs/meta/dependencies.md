# Dependencies

| Komponen | Penggunaan | Sumber versi dan metadata |
| --- | --- | --- |
| Next.js, React, TypeScript | Aplikasi web | `package.json`, `package-lock.json` |
| Prisma, PostgreSQL | Akses data relasional | Manifest, skema Prisma, Compose |
| MongoDB dan driver Node.js | Ringkasan sesi dan telemetri | Compose, Dockerfile, panduan setup |
| MediaPipe Tasks Vision | Estimasi pose di browser | Manifest dan URL aset di halaman sesi |
| Nodemailer, jose, jsonwebtoken, bcrypt | Email dan autentikasi | Manifest dan lockfile |
| XGBoost JSON | Inferensi Live Monitor | `public/models/xgb_activity_model.json` |
| Bifrost dan relay SMTP | Ringkasan dan pengiriman OTP | Konfigurasi runtime |

Gunakan metadata paket terpasang untuk menelusuri lisensi per versi. Asal dataset, lisensi artefak model, dan lisensi aset proyek belum terdokumentasi lengkap. Lihat [License](license.md).
