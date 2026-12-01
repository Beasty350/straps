# API Reference

## Autentikasi

```
Skema   : Cookie sesi (JWT HS256)
Cookie  : straps_session  (HttpOnly, SameSite=Lax, Secure bila COOKIE_SECURE=true)
Masa    : 8 jam
Publik  : /api/login, /api/register/init, /api/register/verify,
          /api/auth/forgot, /api/auth/verify, /api/auth/reset, /api/recap/session
Lainnya : wajib sesi valid, selain itu 401 {"success": false, "error": "Unauthorized"}
```

`requireRole()` memeriksa peran dan status terkini untuk handler admin. Otorisasi per record dibahas di [Catatan Keamanan](security.md).

## Daftar Endpoint

**Auth**

| Method | Endpoint | Body / Query | Respons |
| --- | --- | --- | --- |
| POST | `/api/register/init` | `email, password, name, role, customId, birthDate?, gender?` | 200 OTP dikirim; 400/409/429 |
| POST | `/api/register/verify` | `email, token` (kode OTP) | 200 akun dibuat + cookie; 400/429 |
| POST | `/api/login` | `email, password` | 200 `{success, user}` + cookie; 401/403/429 |
| DELETE | `/api/login` | – | 200, cookie dihapus |
| POST | `/api/auth/forgot` | `email` | 200 `{resetToken, requiresTOTP}` (selalu sama) |
| POST | `/api/auth/verify` | `email`, `token` (OTP email atau TOTP akun lama), `resetToken` | 200 `updateToken` berlaku 5 menit; 400/401/429 |
| POST | `/api/auth/reset` | `updateToken, newPassword` | 200; 400 |

**Pengguna & relasi**

| Method | Endpoint | Fungsi |
| --- | --- | --- |
| GET | `/api/users?coachId=` | Daftar pengguna (client milik coach bila `coachId`) |
| GET | `/api/users/[id]` | Detail pengguna |
| POST | `/api/coach/link-client` | Body `{coachId, clientId}`; 400/404 |
| POST | `/api/coach/unlink-client` | Body sama; melepas tautan |

**Menu latihan**

| Method | Endpoint | Fungsi |
| --- | --- | --- |
| GET | `/api/menus` | Daftar menu sesuai peran (Coach: miliknya; Client: milik Coach-nya) |
| POST | `/api/menus` | Body `{name, exerciseList, clientId?}`; 401 bila tanpa identitas |
| DELETE | `/api/menus?id=` | Hapus menu |
| GET | `/api/menus/[id]` | Detail menu |
| POST | `/api/menus/complete` | Body `{menuId, userId}`. Handler hanya mengembalikan sukses. Training mencatat penyelesaian saat menyimpan recap dan pada daftar lokal di browser. |

**Recap**

| Method | Endpoint | Fungsi |
| --- | --- | --- |
| POST | `/api/recap` | Body `{userId, menuId?, summary, rawPoseData}`; simpan ke Mongo + Postgres; 500 bila salah satu gagal |
| GET | `/api/recap` | Daftar recap (Coach: seluruh client binaan; Client: miliknya) |
| DELETE | `/api/recap?id=` | Hapus recap beserta dokumen Mongo terkait |
| GET | `/api/recap/[id]` | Detail; `?telemetry=true` menyertakan data mentah |
| POST | `/api/recap/session` | Training, Free Style, ROM, Gait, demo. Body: `userId` dan data sesuai mode (`menuId`, `sessionSummary`, `rawPoseData`, `hrSamples`, `hrSummary`, `romData`, `romSummary`, `gaitData`, `gaitSummary`). Respons: `{success, recapId, mongoId}`. |
| GET/DELETE | `/api/recap/session` | Handler daftar dan hapus tersedia. Semua metode pada path ini masuk allowlist publik proxy. |
| POST | `/api/recap/llm` | Body `{recapId}`; menghasilkan ringkasan LLM; 404 bila data tidak ada |

**Monitor, feedback, admin**

| Method | Endpoint | Fungsi |
| --- | --- | --- |
| POST | `/api/logs` | Body `{status, confidence, details}`; 401 tanpa identitas |
| GET | `/api/logs` | Daftar log pengguna |
| GET | `/api/feedback?userId=` | Ambil feedback pengguna |
| POST | `/api/feedback` | Body `{userId, ratings, commentary}` (upsert, 1 per user) |
| GET | `/api/admin/track` | Statistik dan daftar pengguna (ADMIN) |
| POST | `/api/admin/userrole` | Buat user `{name, email, password, role}`; 201/400/409 (ADMIN) |
| PATCH | `/api/admin/userrole` | Ubah `{id, status?, role?, password?}`; 400/404 (ADMIN) |
| DELETE | `/api/admin/userrole` | Hapus `{id}`; 400/404 (ADMIN) |

CORS: `Access-Control-Allow-Origin: *` diatur untuk `/api/*` di `next.config.ts`.

## Format Error Standar

Route baru/admin:

```json
{ "success": false, "error": "Pesan kesalahan" }
```

Route lama:

```json
{ "error": "Pesan kesalahan", "details": "detail teknis opsional" }
```

| Status | Arti |
| --- | --- |
| 400 | Input tidak valid / field wajib kosong |
| 401 | Tidak ada sesi / kredensial salah / kode salah |
| 403 | Akun suspended / peran tidak berhak |
| 404 | Data tidak ditemukan |
| 409 | Duplikat (ID atau email) |
| 429 | Terlalu banyak percobaan (rate limit) |
| 500 | Kesalahan server |

> Catatan: format error belum seragam antar route (lihat rekomendasi).
