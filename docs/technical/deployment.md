# Deployment

## Environment Requirement (Infrastruktur)

| Komponen | Versi / Requirement |
| --- | --- |
| Node.js | ≥ 20.9.0 menurut paket Next.js terpasang. Dockerfile memakai `node:20-alpine`. |
| npm | Mengikuti Node 20 |
| PostgreSQL | 16 |
| MongoDB | 6.0 |
| Docker & Docker Compose | Versi terbaru |
| Server | Linux (x86_64 atau ARM64) |
| Browser klien | Chrome/Edge terbaru (Web Bluetooth); kamera; WebGL |
| HTTPS | Wajib untuk Web Bluetooth dan akses kamera di luar `localhost` |
| LLM | Endpoint chat completions Bifrost untuk ringkasan LLM |
| SMTP | Relay email untuk OTP (default host Brevo) |

## Environment Variables

| Variabel | Wajib | Fungsi |
| --- | --- | --- |
| `DATABASE_URL` | Ya | `postgresql://USER:PASS@HOST:5432/DB?schema=public` |
| `MONGODB_URI` | Ya | `mongodb://USER:PASS@HOST:27017/straps_sensor_data?authSource=straps_sensor_data` |
| `JWT_SECRET` | Ya | Kunci penandatangan JWT dan HMAC OTP. Buat dengan `openssl rand -base64 48` |
| `COOKIE_SECURE` | Disarankan | `true` hanya bila situs memakai HTTPS |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | Ya | Pengiriman OTP |
| `MAIL_FROM` | Ya | Alamat pengirim |
| `BIFROST_API_URL` | Untuk LLM | Endpoint chat completions |
| `BIFROST_API_KEY` | Untuk LLM | Kunci API (**jangan di-hardcode**) |
| `BIFROST_MODEL` | Untuk LLM | Mis. `gemma-4-12b-it-q8` |
| `NEXT_PUBLIC_API_URL` | Opsional | Base URL API pada halaman yang membacanya. Nilai kosong memakai origin aplikasi. |
| `MODEL_API_URL` | Khusus skrip uji | Endpoint yang dipanggil `scripts/test-llm.js`. |

Route ringkasan membaca `BIFROST_API_URL` dan mengirim `BIFROST_API_KEY` sebagai header `x-api-key`.

Contoh `.env` (nilai fiktif):

```env
DATABASE_URL="postgresql://straps_app:GANTI_PASSWORD@localhost:5432/straps_dev?schema=public"
MONGODB_URI="mongodb://straps_app:GANTI_PASSWORD@localhost:27017/straps_sensor_data?authSource=straps_sensor_data"
JWT_SECRET="isi-dengan-string-acak-panjang"
COOKIE_SECURE=false
SMTP_HOST=smtp-relay.brevo.com
SMTP_PORT=587
SMTP_USER=...
SMTP_PASS=...
MAIL_FROM="STRAPS <no-reply@domain-anda>"
BIFROST_API_URL=https://llm.example.com/v1/chat/completions
BIFROST_API_KEY=...
BIFROST_MODEL=gemma-4-12b-it-q8
```

## Instalasi Local Development

```bash
# 1. Ambil kode dan masuk ke folder aplikasi
cd straps

# 2. Jalankan database (Postgres + Mongo) lewat Docker
docker compose up -d straps_postgres straps_mongo

# 3. Buat akun straps_app di kedua database (lihat contoh di bawah)
#    Siapkan .env dengan kredensial yang sama

# 4. Pasang dependensi
npm ci
npm install --no-save --package-lock=false mongodb

# 5. Generate Prisma Client dan buat tabel
npx prisma generate
npx prisma db push          # lihat catatan migrasi di bawah

# 6. (Opsional) isi data awal: DEMO-GUEST, C00001, U00001
npx prisma db seed

# 7. Jalankan
npm run dev                 # Next.js + Prisma Studio
```

`mongodb` diperlukan oleh route recap, tetapi belum terdaftar di `package.json`. Perintah instalasi tambahan di atas berlaku untuk pengembangan lokal.

Aplikasi: http://localhost:3000 — Prisma Studio: http://localhost:5555.

> **Catatan migrasi:** folder `prisma/migrations` tidak ditemukan di repository, sedangkan entrypoint Docker menjalankan `prisma migrate deploy`. Tanpa folder migrasi, perintah tersebut tidak membuat tabel. Pilihan: (a) buat migrasi dengan `npx prisma migrate dev --name init` lalu commit, atau (b) gunakan `prisma db push` saat inisialisasi. **[Verifikasi di lingkungan Anda]**

> **Catatan user database:** `docker-compose.yml` membuat user `admin` pada Postgres/Mongo, tetapi aplikasi memakai user `straps_app`. User dan database tersebut harus dibuat manual (atau melalui restore backup) sebelum web berjalan.

### Membuat user aplikasi (contoh)

```sql
-- PostgreSQL
CREATE USER straps_app WITH PASSWORD 'GANTI_PASSWORD';
GRANT ALL PRIVILEGES ON DATABASE straps_dev TO straps_app;
\c straps_dev
GRANT ALL ON SCHEMA public TO straps_app;
```

```js
// MongoDB shell
use straps_sensor_data
db.createUser({ user: "straps_app", pwd: "GANTI_PASSWORD", roles: [{ role: "readWrite", db: "straps_sensor_data" }] })
```

### Restore data dari backup

```bash
psql -h 127.0.0.1 -U admin straps_dev < straps_postgres_backup.sql
mongorestore --uri="mongodb://admin:PASS@127.0.0.1:27017/?authSource=admin" --archive=straps_mongo_backup.archive
```

## Instalasi Production (Docker Compose)

Layanan pada `docker-compose.yml`:

| Layanan | Image | Port | Catatan |
| --- | --- | --- | --- |
| `straps_postgres` | postgres:16-alpine | 127.0.0.1:5432 | Volume `postgres_data`; hanya lokal/SSH tunnel |
| `straps_mongo` | mongo:6.0 | 127.0.0.1:27017 | Volume `mongo_data`; hanya lokal/SSH tunnel |
| `straps_web` | build dari `Dockerfile` | 3000 | `restart: always`, depends_on kedua DB |

Langkah:

```bash
# 1. Siapkan server (Docker + Compose), clone kode
# 2. Siapkan .env produksi (JANGAN commit) dan sesuaikan environment di compose
# 3. Jalankan database, buat akun straps_app dan inisialisasi skema
docker compose up -d straps_postgres straps_mongo

# 4. Setelah prasyarat di bawah terpenuhi, bangun dan jalankan web
docker compose up -d --build straps_web

# 5. Periksa
docker compose ps
docker compose logs -f straps_web
```

Dockerfile (multi-stage):

| Stage | Tindakan |
| --- | --- |
| `deps` | `npm ci`, `prisma generate` |
| `builder` | Salin sumber, `npm install mongodb zod ai ollama-ai-provider`, `npm run build` (`prisma generate && next build --webpack`), `npm prune --production` |
| `runner` | User non-root `nextjs`, salin `.next`, `public`, `node_modules`, `prisma`, `.env`; entrypoint menjalankan `prisma migrate deploy` lalu `npm run start`; port 3000 |

### Prasyarat sebelum menjalankan web

- Siapkan akun aplikasi dan skema PostgreSQL. `depends_on` mengatur urutan start. Tunggu kedua database siap sebelum menginisialisasi skema.
- Selaraskan kredensial Compose dan masukkan rahasia saat runtime. Dockerfile saat ini menyalin `.env` ke image. Perbaiki build sebelum menggunakan rahasia produksi atau memublikasikan image.
- Entrypoint menjalankan `prisma migrate deploy` tanpa folder migrasi dan melanjutkan ke `npm run start` sekalipun perintah migrasi gagal. Periksa log startup dan skema secara terpisah.
- Healthcheck memanggil `/api/health`. Route tersebut belum tersedia dan proxy dapat mengembalikan 401. Pemeriksaan sekarang hanya gagal bila `fetch` melempar error, sehingga HTTP 401/404 dapat tercatat sehat. Konfigurasikan endpoint health dan periksa status HTTP sebelum memakai healthcheck sebagai indikator kesiapan.

### HTTPS & Reverse Proxy

Pasang Nginx/Caddy di depan port 3000 dengan sertifikat TLS (mis. Let's Encrypt), lalu set `COOKIE_SECURE=true`. Contoh Nginx:

```nginx
server {
  listen 443 ssl;
  server_name straps.example.com;
  ssl_certificate     /etc/letsencrypt/live/straps.example.com/fullchain.pem;
  ssl_certificate_key /etc/letsencrypt/live/straps.example.com/privkey.pem;

  client_max_body_size 10m;   # payload recap bisa beberapa MB

  location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_read_timeout 300s;  # ringkasan LLM sampai 300 detik
  }
}
```

`X-Forwarded-For` dipakai oleh rate limiter untuk mengenali IP klien.

## CI/CD (GitHub Actions)

Berkas: `.github/workflows/docker-arm64.yml`

| Item | Nilai |
| --- | --- |
| Pemicu | Push ke `main`, atau manual (`workflow_dispatch`) |
| Runner | `ubuntu-24.04-arm` (native ARM64, tanpa QEMU) |
| Langkah | Checkout → Buildx → Login Docker Hub → Build & push |
| Tag | `<user>/straps:latest`, `<user>/straps:arm64` |
| Cache | GitHub Actions cache (`type=gha`) |
| Secrets | `DOCKER_HUB_USERNAME`, `DOCKER_HUB_TOKEN` |

Build workflow memerlukan perubahan pada Dockerfile karena checkout GitHub Actions tidak menyediakan `.env` yang diwajibkan oleh instruksi `COPY`. Contoh berikut berlaku setelah image berhasil dibangun dan database dapat dijangkau dari container.

```bash
docker pull <user>/straps:arm64
docker run -d --name straps_web -p 3000:3000 --env-file .env <user>/straps:arm64
```

> Karena `.env` di-`COPY` ke dalam image, hindari mem-push image yang berisi rahasia ke registry publik.

## Operasional

| Tugas | Perintah |
| --- | --- |
| Lihat log | `docker compose logs -f straps_web` |
| Restart web | `docker compose restart straps_web` |
| Update versi | `git pull && docker compose up -d --build straps_web` |
| Backup Postgres | `docker exec straps_postgres pg_dump -U admin straps_dev > backup.sql` |
| Backup Mongo | `docker exec straps_mongo mongodump -u admin -p PASS --authenticationDatabase admin --archive > backup.archive` |
| Prisma Studio | `npm run db:studio` |

## Rollback Plan

```
1. Sebelum deploy: backup Postgres dan Mongo (perintah di atas) dan catat tag image/commit yang berjalan.
2. Jika versi baru bermasalah:
   a. Kembalikan kode:     git checkout <commit-sebelumnya>
      atau tarik tag lama: docker pull <user>/straps:<tag-lama>
   b. Bangun ulang dan jalankan: docker compose up -d --build straps_web
3. Jika perubahan skema database menyebabkan masalah:
   a. Hentikan web:        docker compose stop straps_web
   b. Restore Postgres:    psql ... < backup.sql
   c. Restore Mongo:       mongorestore --archive=backup.archive --drop
   d. Jalankan versi kode lama yang sesuai skema tersebut.
4. Verifikasi: login, buka /client, jalankan satu sesi singkat, cek recap tersimpan.
```

## Troubleshooting Deployment

| Gejala | Penyebab | Solusi |
| --- | --- | --- |
| Login sukses tapi tidak "menempel" | `COOKIE_SECURE=true` di HTTP | Pakai HTTPS atau set false |
| `JWT_SECRET is not set` | Variabel kosong | Isi `.env` dan restart |
| Tabel tidak ada | Tidak ada migrasi / belum `db push` | Lihat catatan migrasi |
| Web tidak bisa konek DB | User `straps_app` belum dibuat / host salah | Buat user, cek `DATABASE_URL` memakai nama service (`straps_postgres`) |
| Container sehat tetapi aplikasi gagal | Healthcheck mengabaikan status HTTP | Periksa log startup, skema, dan respons HTTP |
| OTP tidak terkirim | SMTP salah | Cek `SMTP_*`, lihat log `[mailer]` |
| Ringkasan LLM timeout | Endpoint lambat/tidak terjangkau | Cek `BIFROST_*`, perbesar `proxy_read_timeout` |
| Build gagal karena Prisma client | `generate` belum dijalankan | `npx prisma generate` |
| Kamera/BLE tidak bisa dipakai | Bukan HTTPS | Pasang TLS |
