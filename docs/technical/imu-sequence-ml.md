# IMU & Sequence ML

## Implementasi saat ini

Training berlangganan `heart_rate_measurement` melalui Web Bluetooth. Nilai BPM dapat disimpan di `raw_telemetry.heart_rate_samples` dan diringkas di `session_summaries.heart_rate_summary`. Live Monitor memakai XGBoost dari fitur pose kamera.

## Status topik riset

| Topik | Bukti di checkout |
| --- | --- |
| Fusi dua Polar Verity Sense | Belum ditemukan pembacaan IMU, sinkronisasi antarsensor, atau fusi dengan pose |
| Autoencoder–BiGRU | Belum ditemukan kode pelatihan, artefak bobot, atau inferensi |
| Multiple Instance Learning | Belum ditemukan pipeline pembentukan bag, anotasi, atau evaluasi |

Untuk mendokumentasikan implementasi riset, diperlukan sumber kode atau artefak yang menjelaskan skema sampel, sinkronisasi waktu, dataset, pembagian evaluasi, dan hasil. Lihat [Pose & RepFSM](pose-repfsm.md) untuk pipeline yang tersedia.
