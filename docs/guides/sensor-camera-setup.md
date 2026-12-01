# Sensor & Camera Setup

## Kamera

Letakkan kamera di posisi stabil dengan pencahayaan merata. Pertahankan sendi yang diamati di dalam frame dan beri ruang untuk seluruh gerakan. Gunakan tampak samping atau belakang sesuai pilihan mode Gait. Periksa overlay sebelum mulai merekam.

## Sensor detak jantung

1. Siapkan perangkat yang mengiklankan layanan Bluetooth GATT `heart_rate`.
2. Di Training, tekan tombol koneksi sensor, pilih perangkat dalam dialog browser, dan periksa apakah BPM tampil.
3. Jika memakai Polar Verity Sense, ikuti petunjuk pemasangan resmi perangkat dan konfirmasi BPM terbaca sebelum memulai. Dokumentasi ini belum memiliki hasil uji penempatan atau kompatibilitas untuk model tersebut.

Aplikasi membaca notifikasi HR 8-bit melalui Web Bluetooth. Dukungan format HR 16-bit dan pembacaan akselerometer atau giroskop belum tersedia di kode.
