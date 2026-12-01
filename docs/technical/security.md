# Security

## Kontrol yang tersedia

- Sesi login memakai JWT HS256 melalui cookie HttpOnly dengan SameSite Lax. Pengaturan `COOKIE_SECURE` mengaktifkan atribut Secure.
- Registrasi dan reset memakai OTP email. Penyimpanan OTP dan pembatasan laju berada di memori proses. Reset mendukung TOTP untuk akun lama yang sudah mengaktifkannya.
- Proxy memeriksa JWT pada rute yang diproteksi. Handler Admin memeriksa role dan status akun terhadap database.

## Prioritas perbaikan

| Area | Tindakan defensif |
| --- | --- |
| Akses | Validasi role registrasi di server. Kaitkan identitas dengan sesi dan periksa kepemilikan pada handler. Terapkan autentikasi sesuai kebutuhan tiap metode penyimpanan sesi. |
| Rahasia | Hapus nilai kunci fallback di kode dan rotasi kredensial yang terekspos. Suntikkan rahasia saat runtime dan keluarkan `.env` dari konteks build. |
| OTP | Gunakan penyimpanan bersama dengan TTL jika aplikasi memakai beberapa instance. |
| Data sesi | Batasi akses ke recap, telemetri, hasil uji, dan backup. Gunakan data sintetis untuk laporan publik dan kontribusi. |

Informasi tentang retensi data, penanggung jawab, persetujuan, dan status kepatuhan belum ditetapkan dalam checkout. Peninjauan produksi perlu mencakup pengelolaan data dan vendor pemroses ringkasan. Detail operasional ada di [Deployment](deployment.md).
