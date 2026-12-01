# Troubleshooting

| Gejala | Pemeriksaan |
| --- | --- |
| Build berhenti saat impor MongoDB | Pastikan driver tersedia dan cocok dengan runtime. Lihat [Setup Guide](setup-guide.md). |
| Docker menolak `COPY .env` | Periksa instruksi build dan ubah konfigurasi agar rahasia masuk saat runtime. |
| Login gagal atau sesi tidak bertahan | Periksa `JWT_SECRET`, HTTPS dan `COOKIE_SECURE`, status akun, serta koneksi PostgreSQL. |
| OTP gagal | Verifikasi SMTP, pengirim, waktu kedaluwarsa, dan apakah instance baru menggantikan penyimpanan OTP. |
| Kamera kosong | Periksa secure context, izin perangkat, WebGL, dan akses ke CDN aset model. |
| Recap gagal | Cek log route, koneksi kedua database, dan validitas referensi user/menu. Periksa apakah penulisan sebagian terjadi. |
| Ringkasan gagal | Cek konfigurasi Bifrost, data latihan, dan waktu respons layanan. |
| Container sehat tetapi aplikasi gagal | Cek status HTTP dan kesiapan skema. Probe bawaan hanya mendeteksi kegagalan fetch. |

Redaksi token, kredensial, detail pengguna, dan telemetri pribadi sebelum membagikan log.
