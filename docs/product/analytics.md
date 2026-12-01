# Analytics

| Data | Ukuran yang tersedia | Sumber |
| --- | --- | --- |
| Latihan | Repetisi, skor form, beban, durasi, sudut | `UserRecap`, `session_summaries`, `raw_telemetry` |
| ROM | Sudut terkini dan ekstrem per sendi/sisi | `rom_summary`, `rom_data` |
| Gait | Langkah, cadence, panjang langkah, kecepatan, simetri, stabilitas | `gait_summary`, `gait_data` |
| HR | BPM, min/max/rata-rata, dan zona jika syarat data terpenuhi | `heart_rate_summary`, `heart_rate_samples` |
| Live Monitor | Status klasifikasi dan catatan alarm | `ActivityLog` |

Hubungkan recap ke Mongo melalui `mongodbId`. Periksa mode sesi, satuan, nilai kosong, dan kelengkapan telemetri sebelum agregasi. Akurasi, precision/recall, dan confusion matrix XGBoost belum tercatat. Gunakan [Testing](../technical/testing.md) untuk membedakan hasil skrip sintetis dari tolok ukur model.
