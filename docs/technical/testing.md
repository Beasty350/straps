# Testing

Kategori: Umum
Status: Draft — kolom **Hasil Aktual / Status** diisi saat eksekusi **[ISI MANUAL]**

## Pendekatan Pengujian

| Metode | Peran | Cara Eksekusi |
| --- | --- | --- |
| Black Box | Metode utama. Menguji perilaku dari sisi pengguna (input, aksi, output) pada UI maupun API | Manual di browser dan via Postman/cURL |
| White Box | Pelengkap. Menguji logika engine pose secara terisolasi | Skrip `tsx` di folder `scripts/` |

> **Alasan Black Box jadi utama:** alur inti STRAPS bergantung pada kamera, pencahayaan, posisi tubuh, dan (opsional) sensor BLE asli sehingga sulit diotomasi dan hasil otomasi kurang mewakili pemakaian nyata.

## Acuan Pengujian

Setiap test case diturunkan dari halaman *Kerangka Dokumentasi Software*:

- Kebutuhan Fungsional **FR-01 s.d. FR-29**
- User Story **US-01 s.d. US-12**
- Use Case **UC-01 s.d. UC-15**
- Business Rules **BR-01 s.d. BR-18**
- Kebutuhan Non-Fungsional **NFR-01 s.d. NFR-12**

## Lingkungan & Data Uji

| Item | Nilai |
| --- | --- |
| Browser | Chrome/Edge terbaru (uji tambahan: Firefox/Safari tanpa BLE) |
| Perangkat | Laptop + webcam; ponsel (opsional) |
| Akun uji | Admin, Coach (`C00001`), Client (`U00001`), akun suspended, `DEMO-GUEST` — dibuat via seed / dashboard Admin |
| Sensor | Heart rate BLE standar (opsional) |
| Tools | Postman/cURL, DevTools (Network, Application → Cookies), Prisma Studio |

---

# Black Box Test Cases

## 🔐 Autentikasi & Sesi

| ID | Skenario | Prekondisi | Langkah | Data Uji | Hasil Diharapkan | Ref |
| --- | --- | --- | --- | --- | --- | --- |
| TC-AUTH-01 | Login valid | Akun ada | POST /api/login | Email & password benar | 200, `success:true`, cookie `straps_session` HttpOnly; respons tanpa `password`/`totpSecret` | US-02 |
| TC-AUTH-02 | Password salah | Akun ada | POST /api/login | Password salah | 401 "Invalid email or password" | US-02 |
| TC-AUTH-03 | Email tidak terdaftar | – | POST /api/login | Email acak | 401 pesan sama dengan TC-AUTH-02 (tidak membocorkan akun) | NFR-02 |
| TC-AUTH-04 | Login akun SUSPENDED | Akun status SUSPENDED | POST /api/login dengan password benar | – | 403 "Account is suspended" | BR-05 |
| TC-AUTH-05 | Login akun SUSPENDED password salah | Sama | POST dengan password salah | – | 401 (status suspend tidak terungkap) | NFR-02 |
| TC-AUTH-06 | Email beda huruf besar/kecil | Akun `User@x.com` | Login dengan `user@x.com` | – | Berhasil | – |
| TC-AUTH-07 | Rate limit login | – | Login gagal berulang > 10x/10 menit per email | – | 429 "Too many login attempts" | NFR-05 |
| TC-AUTH-08 | Redirect sesuai role | Login berhasil | Amati halaman tujuan | 3 role | Admin→/admin/dashboard, Coach→/coach/dashboard, Client→/client | US-02 |
| TC-AUTH-09 | Logout | Sudah login | DELETE /api/login | – | Cookie dihapus; akses /client diarahkan ke `/` | FR-03 |
| TC-AUTH-10 | Akses API tanpa cookie | – | GET /api/menus tanpa cookie | – | 401 `{"success":false,"error":"Unauthorized"}` | NFR-03 |
| TC-AUTH-11 | Token kedaluwarsa/rusak | – | Ubah cookie jadi nilai acak | – | 401 pada API; halaman redirect ke `/` | NFR-01 |
| TC-AUTH-12 | Token reset dipakai sebagai sesi | Punya `updateToken` reset | Set sebagai cookie sesi | – | Ditolak (`typ` ≠ session) | NFR-01 |
| TC-AUTH-13 | Login Client menyinkron recap | Ada dokumen Mongo tanpa `UserRecap` | Login sebagai Client | – | Recap baru muncul di riwayat | FR-29 |

## 📝 Registrasi & Reset Password

| ID | Skenario | Prekondisi | Langkah | Data Uji | Hasil Diharapkan | Ref |
| --- | --- | --- | --- | --- | --- | --- |
| TC-REG-01 | Registrasi sukses | Email belum terdaftar | init → verify | Data lengkap + OTP benar | 200, user dibuat, auto-login | US-01 |
| TC-REG-02 | Field wajib kosong | – | POST /register/init tanpa `name` | – | 400 | FR-01 |
| TC-REG-03 | Umur < 13 | – | birthDate tahun ini−10 | – | 400 "at least 13" | BR-03 |
| TC-REG-04 | Format tanggal salah | – | birthDate "abc" | – | 400 | – |
| TC-REG-05 | ID sudah dipakai | ID ada | init dengan customId sama | – | 409 | BR-02 |
| TC-REG-06 | Email sudah terdaftar | Email ada | init | – | 409 | BR-02 |
| TC-REG-07 | OTP salah | init sudah | verify kode salah | – | 400 "Invalid verification code" | US-01 |
| TC-REG-08 | OTP kedaluwarsa | init > 10 menit lalu | verify | – | 400 "session expired" | BR-17 |
| TC-REG-09 | Kirim ulang membatalkan kode lama | init dua kali | verify kode pertama | – | Ditolak; kode kedua diterima | BR-17 |
| TC-REG-10 | Rate limit registrasi | – | init > 5x/menit dari satu IP | – | 429 | NFR-05 |
| TC-REG-11 | Validasi peran registrasi | – | Tinjau validasi di sisi server | Peran di luar Client/Coach | Ditolak. Telaah kode menemukan validasi ini belum tersedia. | BR-01 |
| TC-PWD-01 | Lupa password – akun ada | Akun ada | POST /api/auth/forgot | Email valid | 200 `resetToken`; email OTP terkirim | US-03 |
| TC-PWD-02 | Lupa password – akun tidak ada | – | POST /api/auth/forgot | Email acak | 200 dengan bentuk respons sama | NFR-02 |
| TC-PWD-03 | Verifikasi kode reset benar | Sudah forgot | POST /api/auth/verify | Kode benar | 200 `updateToken` | US-03 |
| TC-PWD-04 | Kode reset salah | – | POST /api/auth/verify | Kode salah | 401 "Invalid code" | US-03 |
| TC-PWD-05 | Kode reset kedaluwarsa | > 15 menit | POST /api/auth/verify | – | 400 "Reset session invalid or expired" | BR-17 |
| TC-PWD-06 | Password baru < 6 | updateToken valid | POST /api/auth/reset | "12345" | 400 | BR-04 |
| TC-PWD-07 | Reset sukses lalu login | – | reset → login | Password baru | Login berhasil, password lama gagal | US-03 |
| TC-PWD-08 | Rate limit verifikasi | – | > 5 percobaan/10 menit | – | 429 | BR-18 |

## 🛡️ Otorisasi & Akses Role

| ID | Skenario | Langkah | Hasil Diharapkan | Ref |
| --- | --- | --- | --- | --- |
| TC-ACL-01 | Client buka /admin/dashboard | Login Client, akses URL | Redirect ke `/client` | FR-07 |
| TC-ACL-02 | Client buka /coach/dashboard | idem | Redirect ke `/client` | FR-07 |
| TC-ACL-03 | Coach buka /admin/dashboard | Login Coach | Redirect ke `/coach/dashboard` | FR-07 |
| TC-ACL-04 | Admin buka /coach/dashboard | Login Admin | Redirect ke `/admin/dashboard` | FR-07 |
| TC-ACL-05 | Tanpa login buka /client | – | Redirect ke `/` | FR-07 |
| TC-ACL-06 | Client memanggil /api/admin/track | Cookie Client | 403 | NFR-03 |
| TC-ACL-07 | Admin di-suspend saat sesi aktif | Suspend Admin lain, ia memanggil API admin | 401/403 pada request berikutnya (cek DB) | NFR-03 |
| TC-ACL-08 | Otorisasi per record | Tinjau sumber identitas dan pemeriksaan kepemilikan di handler menu | Akses mengikuti sesi dan kepemilikan. Telaah kode menemukan pemeriksaan ini belum lengkap. | NFR-03 |

## 👑 Admin

| ID | Skenario | Langkah | Hasil Diharapkan | Ref |
| --- | --- | --- | --- | --- |
| TC-ADM-01 | Lihat statistik | GET /api/admin/track | 200 berisi statistik dan daftar user | FR-23 |
| TC-ADM-02 | Buat user | POST /api/admin/userrole | 201; role default CLIENT bila tidak diisi | FR-24 |
| TC-ADM-03 | Buat user email ada | idem | 409 "User already exists" | FR-24 |
| TC-ADM-04 | Password < min | idem | 400 | BR-04 |
| TC-ADM-05 | Role tidak valid | role "X" | 400 "Invalid role" | BR-01 |
| TC-ADM-06 | Ubah role user lain | PATCH id, role | 200 | FR-24 |
| TC-ADM-07 | Suspend user | PATCH status SUSPENDED | 200; user tidak bisa login | BR-05 |
| TC-ADM-08 | Suspend diri sendiri | PATCH id sendiri | 400 "cannot suspend or demote" | BR-06 |
| TC-ADM-09 | Demote diri sendiri | PATCH role COACH pada diri | 400 | BR-06 |
| TC-ADM-10 | Hapus diri sendiri | DELETE id sendiri | 400 | BR-06 |
| TC-ADM-11 | Hapus user tidak ada | DELETE id acak | 404 | FR-24 |
| TC-ADM-12 | PATCH tanpa perubahan | body hanya `id` | 400 "Nothing to update" | – |
| TC-ADM-13 | Hapus user yang punya menu/recap | DELETE | Periksa hasil (kemungkinan 500 karena foreign key) **[ISI MANUAL]** | – |
| TC-ADM-14 | Polling dashboard | Biarkan tab aktif | Data diperbarui berkala; berhenti saat tab tersembunyi | FR-23 |

## 🤝 Coach–Client & Menu

| ID | Skenario | Langkah | Hasil Diharapkan | Ref |
| --- | --- | --- | --- | --- |
| TC-LNK-01 | Link client valid | POST link-client | 200; `coachId` terisi | UC-05 |
| TC-LNK-02 | ID client tidak ada | idem | 404 | UC-05 |
| TC-LNK-03 | ID milik Coach | idem | 400 "belongs to a Coach" | BR-08 |
| TC-LNK-04 | Parameter kosong | idem | 400 | UC-05 |
| TC-LNK-05 | Unlink | POST unlink-client | `coachId` null; menu Coach hilang dari Client | BR-09 |
| TC-MNU-01 | Buat menu untuk semua client | POST /api/menus tanpa `clientId` | 200, `clientId` null | US-04 |
| TC-MNU-02 | Buat menu khusus client | dengan `clientId` | Hanya client tersebut yang melihat | BR-10 |
| TC-MNU-03 | Buat menu tanpa identitas | tanpa `x-user-id` | 401 | UC-04 |
| TC-MNU-04 | Nama kosong | name kosong | Tersimpan "Custom Program" | – |
| TC-MNU-05 | Client tanpa Coach | GET /api/menus | Daftar kosong | BR-09 |
| TC-MNU-06 | Client dengan Coach | GET /api/menus | Menu milik Coach (umum + khusus dirinya) | BR-10 |
| TC-MNU-07 | Coach melihat menu | GET | Hanya menu miliknya | BR-11 |
| TC-MNU-08 | Hapus menu | DELETE ?id= | 200; tanpa `id` → 400 | FR-09 |
| TC-MNU-09 | Struktur `exerciseList` | Buat 3 set Squat | Tersimpan 3 elemen dengan `set_index`/`total_sets` | FR-08 |

## 🏋️ Training & Free Style

| ID | Skenario | Prekondisi | Langkah | Hasil Diharapkan | Ref |
| --- | --- | --- | --- | --- | --- |
| TC-TRN-01 | Kamera diizinkan | Izin kamera | Start sesi | Video & overlay landmark tampil | FR-11 |
| TC-TRN-02 | Kamera ditolak | Blokir izin | Start | Pesan kesalahan jelas, tidak crash | FR-11 |
| TC-TRN-03 | Hitung repetisi valid (Squat) | Menu Squat | Lakukan 5 squat penuh | Repetisi = 5 | FR-11 |
| TC-TRN-04 | Gerakan tidak penuh | – | Squat setengah (ROM < 40°) | Repetisi tidak bertambah | FR-11 |
| TC-TRN-05 | Terlalu cepat/lambat | – | Rep < 0,5 detik atau > 12 detik | Tidak dihitung | FR-11 |
| TC-TRN-06 | Tubuh tidak terlihat | – | Keluar sebagian frame | Umpan balik "not visible", FSM tidak maju | FR-12 |
| TC-TRN-07 | Latihan salah | Terpilih Bicep Curl | Lakukan squat | Peringatan "wrong exercise", rep tidak bertambah | BR-16 |
| TC-TRN-08 | Hammer Curl pergelangan salah | Hammer Curl | Telapak menghadap atas | Umpan balik validasi pergelangan | FR-12 |
| TC-TRN-09 | Bicep/Hammer kiri & kanan | – | Gerakkan satu lengan | Hanya counter sisi tersebut bertambah | FR-11 |
| TC-TRN-10 | Skor form | – | Gerakan baik vs buruk | Skor/kualitas berbeda sesuai ambang | FR-12 |
| TC-TRN-11 | Pergantian set & istirahat | Menu 3 set | Selesaikan satu set | Waktu istirahat tampil lalu set berikut | FR-11 |
| TC-TRN-12 | 16 latihan terdeteksi | Setiap latihan | Lakukan tiap latihan 3 rep | Semua counter menghitung **[ISI MANUAL per latihan]** | FR-11 |
| TC-TRN-13 | Heart rate BLE tersambung | Sensor tersedia | Klik hubungkan | BPM tampil dan terekam | FR-15 |
| TC-TRN-14 | Browser tanpa Web Bluetooth | Firefox | Klik hubungkan | Pesan "tidak didukung" | FR-15 |
| TC-TRN-15 | Simpan recap | Selesai sesi | – | POST /api/recap/session 200; data di Mongo + Postgres | FR-16 |
| TC-TRN-16 | Gagal Mongo | Matikan Mongo | Selesai sesi | 500 "MongoDB Failed", pesan ke user | FR-16 |
| TC-FRE-01 | Susun Free Style | – | Tambah round/latihan, atur rep & beban | Tersimpan di state, bisa mulai | FR-14 |
| TC-FRE-02 | Hapus round terakhir | 1 round | Tombol hapus | Dinonaktifkan | FR-14 |
| TC-FRE-03 | Mulai tanpa round | 0 round | Tombol Build | Dinonaktifkan | FR-14 |
| TC-FRE-04 | Recap Free Style | Selesai | Cek `UserRecap.menuId` | `null` | BR-14 |

## 🦵 Rehab (ROM & Gait)

| ID | Skenario | Langkah | Hasil Diharapkan | Ref |
| --- | --- | --- | --- | --- |
| TC-ROM-01 | Sudut sendi tampil | Buka ROM, gerakkan siku | Nilai current berubah real-time | FR-19 |
| TC-ROM-02 | Min/Max | Fleksi dan ekstensi penuh | Min dan Max terupdate | FR-19 |
| TC-ROM-03 | Reset | Tekan reset | Semua nilai kembali awal | FR-19 |
| TC-ROM-04 | Kiri/kanan independen | Gerakkan satu sisi | Hanya sisi itu berubah | FR-19 |
| TC-ROM-05 | Akurasi vs goniometer | Bandingkan dengan alat ukur | Selisih dicatat **[ISI MANUAL]** | FR-19 |
| TC-ROM-06 | Simpan hasil ROM | Mulai perekaman, ukur ROM, lalu simpan | `rom_summary` dan `rom_data` tersimpan, dengan `UserRecap` terhubung | FR-30 |
| TC-GAIT-01 | Tampak samping | Berjalan menyamping | Langkah, cadence, panjang langkah, kecepatan muncul | FR-20 |
| TC-GAIT-02 | Tampak belakang | Berjalan membelakangi kamera | Lebar langkah, simetri, sway muncul | FR-20 |
| TC-GAIT-03 | Hitung langkah | Berjalan 10 langkah | stepCount ≈ 10 (kiri+kanan) | FR-20 |
| TC-GAIT-04 | Ganti tampilan | Pindah side↔rear | Metrik direset sesuai tampilan | FR-20 |
| TC-GAIT-05 | Simpan hasil Gait | Rekam hingga metrik tersedia, lalu simpan | `gait_summary` dan `gait_data` tersimpan, dengan `UserRecap` terhubung | FR-30 |

## 👁️ Live Monitor

| ID | Skenario | Langkah | Hasil Diharapkan | Ref |
| --- | --- | --- | --- | --- |
| TC-MON-01 | Standing | Berdiri | Status Standing | FR-21 |
| TC-MON-02 | Sitting | Duduk | Status Sitting | FR-21 |
| TC-MON-03 | Alarm di luar zona aman | Gunakan rekaman atau fixture pose dan atur zona sehingga lebih dari 70% landmark berada di luar zona saat klasifikasi jatuh bertahan lebih dari 10 detik | Alarm visual dan log segera. Tanpa zona, status jatuh tetap bisa tampil. | FR-21 |
| TC-MON-04 | Log berkala | Biarkan monitor menerima pose selama lebih dari 60 detik | `ActivityLog` bertambah | FR-22 |
| TC-MON-05 | Log tanpa identitas | POST /api/logs tanpa header | 401 | FR-22 |
| TC-MON-06 | Pencahayaan buruk | Ruangan gelap | Tidak crash; status tidak stabil dicatat **[ISI MANUAL]** | NFR-07 |
| TC-MON-07 | False positive jatuh | Membungkuk/duduk cepat | Dicatat tingkat salah deteksi **[ISI MANUAL]** | FR-21 |

## 📊 Recap & LLM

| ID | Skenario | Langkah | Hasil Diharapkan | Ref |
| --- | --- | --- | --- | --- |
| TC-RCP-01 | Daftar recap Client | GET /api/recap | Hanya recap milik Client | FR-17 |
| TC-RCP-02 | Daftar recap Coach | GET | Recap seluruh client binaan | FR-17 |
| TC-RCP-03 | Detail recap | GET /api/recap/[id] | Ringkasan + durasi | FR-17 |
| TC-RCP-04 | Telemetri | `?telemetry=true` | Data mentah + sampel HR | FR-17 |
| TC-RCP-05 | Hapus recap | DELETE ?id= | Row dan dokumen Mongo terhapus; `id` kosong 400; tidak ada 404 | FR-17 |
| TC-RCP-06 | Grafik zoom | Klik zoom +/− | Zoom 1x–4x | FR-17 |
| TC-LLM-01 | Ringkasan LLM sukses | POST /api/recap/llm | Dua paragraf; tersimpan di `sessionSummary` | FR-18 |
| TC-LLM-02 | Recap tidak ada | recapId acak | 404 | FR-18 |
| TC-LLM-03 | Tanpa data latihan | Recap tanpa `exercise_summary` | 404 "No biomechanical data" | FR-18 |
| TC-LLM-04 | LLM timeout | Matikan endpoint LLM | Error ditangani, UI tidak membeku (batas 120 dtk) | FR-18 |
| TC-LLM-05 | Tanpa data HR | Sesi tanpa sensor | Narasi tanpa bagian detak jantung | FR-18 |

## 💬 Feedback & UI

| ID | Skenario | Langkah | Hasil Diharapkan | Ref |
| --- | --- | --- | --- | --- |
| TC-FBK-01 | Kirim feedback | POST /api/feedback | 200, tersimpan | FR-26 |
| TC-FBK-02 | Kirim lagi | POST kedua | Diperbarui (tetap 1 baris) | BR-12 |
| TC-FBK-03 | Tanpa userId | POST tanpa userId | 401 | FR-26 |
| TC-FBK-04 | GET tanpa userId | GET | 400 | FR-26 |
| TC-UI-01 | Ganti bahasa | Toggle EN↔ID | Semua teks berganti | FR-27 |
| TC-UI-02 | Ganti tema | Toggle terang/gelap | Tema berubah, kontras terbaca | FR-27 |
| TC-UI-03 | Responsif | Lebar 375px | Tidak ada scroll horizontal | NFR-08 |
| TC-DEM-01 | Demo landing | Jalankan demo tanpa login | Berjalan; recap `DEMO-GUEST` | FR-28 |

---

# White Box (Unit / Skrip)

| Skrip | Target | Cara Menjalankan | Hasil |
| --- | --- | --- | --- |
| `scripts/test_rehab_core.ts` | `RehabCore`, counter FSM | `node --import tsx scripts/test_rehab_core.ts` | Checkout d91a1e1, 1 Desember 2026: 7 keluaran non-null, tanpa exception |
| `scripts/test_har_core.ts` | `HARCore`, `XGBoostPredictor` | `node --import tsx scripts/test_har_core.ts` | Checkout d91a1e1, 1 Desember 2026: 4 panggilan selesai. Keempat input sintetis menghasilkan `Fall Detected`. |
| `scripts/test-llm.js` | Endpoint LLM | `MODEL_API_URL=<endpoint-uji> node scripts/test-llm.js` | **[ISI MANUAL]** |
| `scripts/check_logs.ts`, `seed_log.ts` | Seed & cek log aktivitas | `npx tsx scripts/...` | – |

Kedua skrip engine memakai landmark sintetis dan mencetak hasil. Pengujian kamera, kebenaran hitungan repetisi, dan akurasi klasifikasi masih memerlukan data uji yang sesuai.

Kandidat unit test yang belum ada (saran):

| Unit | Alasan |
| --- | --- |
| `calculateAngle` (MathUtils) | Fungsi murni, mudah diuji |
| `checkRateLimit` | Logika jendela waktu |
| `generateOtp` / `hashOtp` / `otpMatches` | Keamanan |
| `RepFSM.update` dengan deret metrik sintetis | Verifikasi repetisi, idle, ROM minimal |
| `normalizeExerciseName` | Pemetaan nama |

---

# Jenis Pengujian Selain Fungsional

| Jenis | Cakupan | Status |
| --- | --- | --- |
| Keamanan | Verifikasi temuan di [Security](security.md) (otorisasi per record, validasi peran registrasi, pembatasan akses sesi) | **[ISI MANUAL]** |
| Performa | FPS pose pada laptop/ponsel berbeda; ukuran payload `POST /api/recap/session` (peringatan di kode pada > 4 MB) | **[ISI MANUAL]** |
| Kompatibilitas | Chrome, Edge, Firefox, Safari; Android/iOS | **[ISI MANUAL]** |
| Akurasi model | Standing/Sitting/Fall: confusion matrix | **[ISI MANUAL]** |
| Usability | Uji dengan Coach & Client sungguhan | **[ISI MANUAL]** |

# Template Pelaporan Defect

| ID | Judul | Modul | Severity (Critical/Major/Minor) | Langkah Reproduksi | Hasil Aktual | Hasil Diharapkan | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| BUG-001 | | | | | | | Open |
