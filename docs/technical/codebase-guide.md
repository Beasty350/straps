# Codebase Guide

| Lokasi | Isi |
| --- | --- |
| [app](../../app) | App Router, halaman Client/Coach/Admin, dan Route Handlers di `app/api` |
| [lib/pose](../../lib/pose) | Ekstraksi fitur, filter, aturan latihan, FSM, dan inferensi XGBoost |
| [lib/rehab](../../lib/rehab) | Analisis gait |
| [lib/helper](../../lib/helper) | SMTP, OTP, rate limit, dan utilitas |
| [prisma](../../prisma) | Skema PostgreSQL, seed, dan client generated |
| [public/models](../../public/models) | Artefak model XGBoost |
| [scripts](../../scripts) | Skrip pemeriksaan dan utilitas data |
| [proxy.ts](../../proxy.ts) | Gerbang akses halaman dan API |

Untuk perubahan fitur, telusuri halaman pemanggil, handler, dan skema penyimpanan dalam urutan tersebut. Generate client Prisma dari skema saat model berubah. Untuk daftar rute lihat [API Reference](api-reference.md).
