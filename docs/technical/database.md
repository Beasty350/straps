# Database

STRAPS memakai dua database dengan pembagian tugas yang jelas:

| Database | Fungsi | Akses |
| --- | --- | --- |
| **PostgreSQL 16** | Data terstruktur: akun, relasi Coach–Client, menu, rekap sesi, log aktivitas, feedback | Prisma ORM (`prisma/schema.prisma`) |
| **MongoDB 6** (`straps_sensor_data`) | Data besar/semi-terstruktur: ringkasan sesi dan telemetri mentah | Driver `mongodb` (`lib/mongodb/mongodb.ts`) |

Penghubung keduanya: kolom `UserRecap.mongodbId` ↔ `_id` dokumen di `session_summaries`.

## 🗺️ Entity Relationship Diagram (ERD)

```mermaid
erDiagram
    USER ||--o{ USER : "coach -> clients"
    USER ||--o{ TRAINING_MENU : "author"
    USER |o--o{ TRAINING_MENU : "client penerima"
    USER ||--o{ USER_RECAP : "memiliki"
    TRAINING_MENU |o--o{ USER_RECAP : "dijalankan"
    USER ||--o{ ACTIVITY_LOG : "menghasilkan"
    USER ||--o| SYSTEM_FEEDBACK : "memberi"
    USER_RECAP }o..o| MONGO_SESSION_SUMMARY : "mongodbId"
    MONGO_SESSION_SUMMARY ||--o| MONGO_RAW_TELEMETRY : "sessionId"

    USER {
        string id PK
        string email UK
        string password
        string name
        datetime birthDate
        string gender
        string role
        string status
        string coachId FK
        string totpSecret
        boolean totpEnabled
        boolean isAdminCreated
        datetime createdAt
    }
    TRAINING_MENU {
        string id PK
        string name
        string authorId FK
        string clientId FK
        json exerciseList
        datetime createdAt
    }
    USER_RECAP {
        string id PK
        string userId FK
        string menuId FK
        json sessionSummary
        boolean isCompleted
        int sessionDuration
        datetime completedAt
        string mongodbId UK
    }
    ACTIVITY_LOG {
        string id PK
        string userId FK
        datetime timeStamp
        string status
        string confidence
        json details
    }
    SYSTEM_FEEDBACK {
        string id PK
        string userId FK
        text commentary
        int rating
        datetime createdAt
        datetime updatedAt
    }
    MONGO_SESSION_SUMMARY {
        objectid _id PK
        string userId
        date created_at
        array exercise_summary
        object heart_rate_summary
    }
    MONGO_RAW_TELEMETRY {
        objectid _id PK
        objectid sessionId
        array exercise_data
        array heart_rate_samples
    }
```

## 📋 Gambaran Umum Database

### Entitas Utama

| Entitas | Tabel/Koleksi | Fungsi |
| --- | --- | --- |
| User | `User` | Akun semua peran; menyimpan peran, status, relasi Coach, dan data TOTP |
| TrainingMenu | `TrainingMenu` | Program latihan yang dibuat Coach |
| UserRecap | `UserRecap` | Rekap sesi latihan per pengguna |
| ActivityLog | `ActivityLog` | Log hasil Live Monitor |
| SystemFeedback | `SystemFeedback` | Satu feedback per pengguna |
| session_summaries | MongoDB | Ringkasan ringan per sesi |
| raw_telemetry | MongoDB | Data mentah per sesi (sudut, sampel HR) |

### Ringkasan Hubungan

| Relasi | Kardinalitas | Keterangan |
| --- | --- | --- |
| User (Coach) → User (Client) | 1 : N | Self-relation lewat `coachId` |
| User → TrainingMenu (author) | 1 : N | Coach pembuat menu |
| User → TrainingMenu (client) | 1 : N (opsional) | Menu khusus client; `null` = untuk semua client |
| User → UserRecap | 1 : N | Rekap milik pengguna |
| TrainingMenu → UserRecap | 1 : N (opsional) | `menuId` null untuk Free Style, ROM, Gait, dan sesi lain tanpa menu |
| User → ActivityLog | 1 : N | |
| User → SystemFeedback | 1 : 0..1 | `userId` unik; cascade delete |
| UserRecap ↔ session_summaries | 1 : 0..1 | Via `mongodbId` unik |

## 🗃️ Struktur Tabel (PostgreSQL)

### User

| Kolom | Tipe | Constraint | Keterangan |
| --- | --- | --- | --- |
| id | String | PK | ID kustom (mis. `C00001`, `U00001`, `DEMO-GUEST`) |
| email | String? | UNIQUE | |
| password | String? | | Hash bcrypt |
| name | String | NOT NULL | |
| birthDate | DateTime? | | |
| gender | String? | | |
| role | String | NOT NULL | `ADMIN` / `COACH` / `CLIENT` |
| status | String | default `ACTIVE` | `ACTIVE` / `SUSPENDED` |
| coachId | String? | FK → User.id | Coach pembimbing |
| totpSecret | String? | | Rahasia TOTP |
| totpEnabled | Boolean | default false | |
| isAdminCreated | Boolean | default false | Dibuat oleh Admin/seed |
| createdAt | DateTime | default now() | |

### TrainingMenu

| Kolom | Tipe | Constraint | Keterangan |
| --- | --- | --- | --- |
| id | String | PK, cuid() | |
| name | String | default "Custom Program" | |
| authorId | String | FK → User.id | Coach |
| clientId | String? | FK → User.id | Target client; null = semua |
| exerciseList | Json | NOT NULL | Array per set |
| createdAt | DateTime | default now() | |

Contoh `exerciseList`:

```json
[
  { "name": "Squat", "reps": 10, "weight": 20, "rest_time_seconds": 30, "set_index": 1, "total_sets": 3 },
  { "name": "Squat", "reps": 10, "weight": 20, "rest_time_seconds": 30, "set_index": 2, "total_sets": 3 }
]
```

### UserRecap

| Kolom | Tipe | Constraint | Keterangan |
| --- | --- | --- | --- |
| id | String | PK, cuid() | |
| userId | String | FK → User.id | |
| menuId | String? | FK → TrainingMenu.id | null untuk Free Style, ROM, Gait, dan sesi lain tanpa menu |
| sessionSummary | Json | | Ringkasan sesi; juga memuat ringkasan LLM bila dibuat |
| isCompleted | Boolean | default false | |
| sessionDuration | Int | default 0 | Detik |
| completedAt | DateTime | default now() | |
| mongodbId | String? | UNIQUE | `_id` dokumen `session_summaries` |

### ActivityLog

| Kolom | Tipe | Constraint | Keterangan |
| --- | --- | --- | --- |
| id | String | PK, cuid() | |
| userId | String | FK → User.id | |
| timeStamp | DateTime | default now() | |
| status | String? | | Standing / Sitting / Fall Detected |
| confidence | String? | | Probabilitas model |
| details | Json? | | Data tambahan |

### SystemFeedback

| Kolom | Tipe | Constraint | Keterangan |
| --- | --- | --- | --- |
| id | String | PK, cuid() | |
| userId | String | UNIQUE, FK → User.id (cascade) | Satu feedback per pengguna |
| commentary | String (Text) | NOT NULL | Handler menyimpan JSON sebagai teks, termasuk komentar dan rincian rating kategori |
| rating | Int? | | Rata-rata rating kategori numerik, dibulatkan |
| createdAt, updatedAt | DateTime | | |
| (index) | | `@@index([userId])` | |

## 🍃 Koleksi MongoDB (`straps_sensor_data`)

| Koleksi | Isi | Ditulis melalui |
| --- | --- | --- |
| `session_summaries` | `userId`, `created_at`, `exercise_summary[]` (nama latihan, repsDone, correctReps, repsImprovement, weight, score, `ui_summary` {total_frames, duration_seconds}, `precalculatedMetrics` {jointStats[]}), `heart_rate_summary` {avg, min, max} | `POST /api/recap` |
| `raw_telemetry` | `sessionId` (→ `session_summaries._id`), `exercise_data[]` (sampel sudut mentah), sampel detak jantung | `POST /api/recap` |
| `raw_pose_streams` | Koleksi lama sebelum pemisahan ringkasan dan telemetri | Sumber migrasi untuk `scripts/mongodb_split.js` |

Training, Free Style, ROM, Gait, dan demo landing menulis melalui `POST /api/recap/session`. Handler `POST /api/recap` juga tersedia untuk penyimpanan latihan.

| Data tambahan | Koleksi |
| --- | --- |
| `gait_summary`, `rom_summary`, analisis zona HR bila tersedia | `session_summaries` |
| `userId`, `gait_data`, `rom_data`, `heart_rate_samples` | `raw_telemetry` |

Endpoint menyimpan ringkasan lalu telemetri ke MongoDB, kemudian membuat `UserRecap` di PostgreSQL. Kegagalan setelah salah satu penulisan dapat meninggalkan data parsial. Untuk ROM/Gait, `menuId` kosong dan status selesai serta durasi mengikuti nilai default bila `sessionSummary` tidak dikirim.

Skrip `scripts/mongodb_split.js` mempertahankan `_id` lama pada ringkasan dan memakainya sebagai `sessionId` pada telemetri. Skrip memakai insert dan perlu dicek sebelum diulang pada koleksi yang sudah berisi data.

## 🔗 Relasi Antar Entitas

### User → User (Coach–Client)
Seorang Client memiliki maksimal satu Coach (`coachId`). Coach dapat membimbing banyak Client. Penautan dilakukan lewat `POST /api/coach/link-client`.

### User → TrainingMenu
- Sebagai **author**: Coach yang membuat menu.
- Sebagai **client**: penerima khusus. Jika `clientId` null, menu terlihat oleh semua Client binaan Coach tersebut.

### User → UserRecap → TrainingMenu
Setiap sesi menghasilkan satu `UserRecap`. `menuId` terisi bila sesi berasal dari menu Coach.

### UserRecap ↔ MongoDB
`mongodbId` menghubungkan rekap dengan ringkasan di Mongo. Saat login Client, `syncRecapsFromMongo` membuat `UserRecap` untuk dokumen Mongo yang belum punya pasangan. Menghapus recap juga menghapus dokumen `session_summaries` dan `raw_telemetry` terkait.

### User → SystemFeedback
Satu-ke-satu; dihapus otomatis saat user dihapus.

> **Perhatian integritas:** `TrainingMenu`, `UserRecap`, dan `ActivityLog` tidak memiliki `onDelete: Cascade`. Menghapus User yang masih memiliki data tersebut akan gagal karena batasan foreign key kecuali data terkait dihapus lebih dulu. **[Verifikasi di lingkungan Anda]**

## 🌱 Seed Data

`prisma/seed.ts` membuat:

| ID | Peran | Tujuan |
| --- | --- | --- |
| `DEMO-GUEST` | CLIENT | Akun tamu untuk demo landing page tanpa login |
| `C00001` | COACH | Coach contoh |
| `U00001` | CLIENT | Client contoh |

Jalankan: `npx prisma db seed`.

## 💾 Backup

| Berkas | Isi |
| --- | --- |
| `straps_postgres_backup.sql` | Nama contoh untuk dump PostgreSQL yang dibuat operator |
| `straps_mongo_backup.archive` | Arsip MongoDB (`mongodump --archive`) |

Perintah contoh:

```bash
# Backup
pg_dump -h 127.0.0.1 -U admin straps_dev > straps_postgres_backup.sql
mongodump --uri="$MONGODB_URI" --archive=straps_mongo_backup.archive

# Restore
psql -h 127.0.0.1 -U admin straps_dev < straps_postgres_backup.sql
mongorestore --uri="$MONGODB_URI" --archive=straps_mongo_backup.archive
```
