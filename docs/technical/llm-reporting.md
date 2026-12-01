# LLM Reporting

`POST /api/recap/llm` menerima `recapId`. Handler membaca recap dan ringkasan latihan yang terkait, membangun prompt dari metrik gerakan dan HR yang tersedia, lalu memanggil endpoint chat completions Bifrost. Ringkasan yang dihasilkan disimpan di `UserRecap.sessionSummary`.

| Konfigurasi | Kegunaan |
| --- | --- |
| `BIFROST_API_URL` | URL lengkap layanan chat completions |
| `BIFROST_API_KEY` | Kunci layanan melalui konfigurasi server |
| `BIFROST_MODEL` | Model yang diminta ke layanan |
| `MODEL_API_URL` | Target terpisah untuk `scripts/test-llm.js` |

Batas waktu fetch adalah 120 detik. Ringkasan memerlukan data biomekanik latihan. Hosting LLM lokal belum didokumentasikan sebagai jalur runtime repo ini. Untuk layanan yang dihosting sendiri, verifikasi kompatibilitas kontrak URL, autentikasi, dan respons sebelum mengarahkannya ke aplikasi. Lihat [Deployment](deployment.md).
