# Database

STRAPS uses two databases.

| Database | Purpose | Access |
| --- | --- | --- |
| **PostgreSQL 16** | Structured data including accounts, Coach–Client links, menus, recaps, activity logs, and feedback | Prisma ORM (`prisma/schema.prisma`) |
| **MongoDB 6** (`straps_sensor_data`) | Large or semi-structured session summaries and raw telemetry | Driver `mongodb` (`lib/mongodb/mongodb.ts`) |

`UserRecap.mongodbId` points to the document `_id` in `session_summaries`.

## 🗺️ Entity Relationship Diagram (ERD)

```mermaid
erDiagram
    USER ||--o{ USER : "coach -> clients"
    USER ||--o{ TRAINING_MENU : "author"
    USER |o--o{ TRAINING_MENU : "assigned client"
    USER ||--o{ USER_RECAP : "owns"
    TRAINING_MENU |o--o{ USER_RECAP : "used for"
    USER ||--o{ ACTIVITY_LOG : "generates"
    USER ||--o| SYSTEM_FEEDBACK : "submits"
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

## 📋 Database Overview

### Main Entities

| Entity | Table or Collection | Purpose |
| --- | --- | --- |
| User | `User` | Accounts, roles, statuses, Coach links, and TOTP data |
| TrainingMenu | `TrainingMenu` | Coach-authored training program |
| UserRecap | `UserRecap` | Session recap per user |
| ActivityLog | `ActivityLog` | Live Monitor activity log |
| SystemFeedback | `SystemFeedback` | One feedback record per user |
| session_summaries | MongoDB | Lightweight per-session summary |
| raw_telemetry | MongoDB | Raw session data including angles and HR samples |

### Relationships

| Relationship | Cardinality | Notes |
| --- | --- | --- |
| User (Coach) → User (Client) | 1 : N | Self-relation through `coachId` |
| User → TrainingMenu (author) | 1 : N | Coach who authored the menu |
| User → TrainingMenu (client) | 1 : N (optional) | Client-specific menu. `null` makes it available to all assigned clients. |
| User → UserRecap | 1 : N | User's recaps |
| TrainingMenu → UserRecap | 1 : N (optional) | `menuId` Null for Free Style, ROM, Gait, and other sessions without a menu |
| User → ActivityLog | 1 : N | |
| User → SystemFeedback | 1 : 0..1 | Unique `userId` with cascade delete |
| UserRecap ↔ session_summaries | 1 : 0..1 | Through unique `mongodbId` |

## 🗃️ Table Structure (PostgreSQL)

### User

| Column | Type | Constraint | Notes |
| --- | --- | --- | --- |
| id | String | PK | Custom ID (e.g. `C00001`, `U00001`, `DEMO-GUEST`) |
| email | String? | UNIQUE | |
| password | String? | | bcrypt hash |
| name | String | NOT NULL | |
| birthDate | DateTime? | | |
| gender | String? | | |
| role | String | NOT NULL | `ADMIN` / `COACH` / `CLIENT` |
| status | String | default `ACTIVE` | `ACTIVE` / `SUSPENDED` |
| coachId | String? | FK → User.id | Assigned Coach |
| totpSecret | String? | | TOTP secret |
| totpEnabled | Boolean | default false | |
| isAdminCreated | Boolean | default false | Created by Admin or seed |
| createdAt | DateTime | default now() | |

### TrainingMenu

| Column | Type | Constraint | Notes |
| --- | --- | --- | --- |
| id | String | PK, cuid() | |
| name | String | default "Custom Program" | |
| authorId | String | FK → User.id | Coach |
| clientId | String? | FK → User.id | Target Client. Null means all assigned Clients. |
| exerciseList | Json | NOT NULL | Array per set |
| createdAt | DateTime | default now() | |

Example `exerciseList`

```json
[
  { "name": "Squat", "reps": 10, "weight": 20, "rest_time_seconds": 30, "set_index": 1, "total_sets": 3 },
  { "name": "Squat", "reps": 10, "weight": 20, "rest_time_seconds": 30, "set_index": 2, "total_sets": 3 }
]
```

### UserRecap

| Column | Type | Constraint | Notes |
| --- | --- | --- | --- |
| id | String | PK, cuid() | |
| userId | String | FK → User.id | |
| menuId | String? | FK → TrainingMenu.id | Null for Free Style, ROM, Gait, and other sessions without a menu |
| sessionSummary | Json | | Session summary with the LLM summary when generated |
| isCompleted | Boolean | default false | |
| sessionDuration | Int | default 0 | Seconds |
| completedAt | DateTime | default now() | |
| mongodbId | String? | UNIQUE | Document `_id` in `session_summaries` |

### ActivityLog

| Column | Type | Constraint | Notes |
| --- | --- | --- | --- |
| id | String | PK, cuid() | |
| userId | String | FK → User.id | |
| timeStamp | DateTime | default now() | |
| status | String? | | Standing / Sitting / Fall Detected |
| confidence | String? | | Model probability |
| details | Json? | | Additional data |

### SystemFeedback

| Column | Type | Constraint | Notes |
| --- | --- | --- | --- |
| id | String | PK, cuid() | |
| userId | String | UNIQUE, FK → User.id (cascade) | One feedback record per user |
| commentary | String (Text) | NOT NULL | Stores JSON as text with commentary and category rating breakdown |
| rating | Int? | | Rounded mean of numeric category ratings |
| createdAt, updatedAt | DateTime | | |
| (index) | | `@@index([userId])` | |

## 🍃 MongoDB Collections (`straps_sensor_data`)

| Collection | Contents | Written via |
| --- | --- | --- |
| `session_summaries` | `userId`, `created_at`, `exercise_summary[]` (exercise name, repsDone, correctReps, repsImprovement, weight, score, `ui_summary` {total_frames, duration_seconds}, `precalculatedMetrics` {jointStats[]}), `heart_rate_summary` {avg, min, max} | `POST /api/recap` |
| `raw_telemetry` | `sessionId` (→ `session_summaries._id`), `exercise_data[]` (raw angle samples), heart rate samples | `POST /api/recap` |
| `raw_pose_streams` | Legacy collection from before summaries and telemetry were split | Migration source for `scripts/mongodb_split.js` |

Training, Free Style, ROM, Gait, and the landing-page demo save through `POST /api/recap/session`. `POST /api/recap` also supports exercise sessions.

| Additional data | Collection |
| --- | --- |
| `gait_summary`, `rom_summary`, heart rate zone analysis when available | `session_summaries` |
| `userId`, `gait_data`, `rom_data`, `heart_rate_samples` | `raw_telemetry` |

The endpoint writes the summary, then telemetry to MongoDB, and creates a `UserRecap` in PostgreSQL. A failure after a write can leave partial data. For ROM and Gait, `menuId` is null. Completion status and duration use their defaults if `sessionSummary` is omitted.

`scripts/mongodb_split.js` preserves the old `_id` on the summary and uses it as the telemetry `sessionId`. It inserts documents, so check existing collection contents before rerunning it.

## 🔗 Entity Relationships

### User → User (Coach–Client)
A Client may have at most one Coach (`coachId`). A Coach can support multiple Clients. Links are created through `POST /api/coach/link-client`.

### User → TrainingMenu
- The **author** is the Coach who creates the menu.
- The **client** is the designated recipient. A null `clientId` makes the menu visible to all Clients assigned to the Coach.

### User → UserRecap → TrainingMenu
Each saved session creates one `UserRecap`. Sessions based on a Coach's menu include `menuId`.

### UserRecap ↔ MongoDB
`mongodbId` links the recap to its MongoDB summary. At Client login, `syncRecapsFromMongo` creates missing `UserRecap` rows for MongoDB summaries. Deleting a recap also attempts to delete its associated `session_summaries` and `raw_telemetry` documents.

### User → SystemFeedback
One-to-one. Deleting the user cascades to the feedback.

Required relations from `TrainingMenu`, `UserRecap`, and `ActivityLog` lack `onDelete: Cascade`. Foreign keys can prevent user deletion while related records exist. Verify against the deployed schema.

## 🌱 Seed Data

Accounts created by `prisma/seed.ts`

| ID | Role | Purpose |
| --- | --- | --- |
| `DEMO-GUEST` | CLIENT | Guest account for the signed-out landing page demo |
| `C00001` | COACH | Sample Coach |
| `U00001` | CLIENT | Sample Client |

Run `npx prisma db seed`.

## 💾 Backup

| File | Contents |
| --- | --- |
| `straps_postgres_backup.sql` | Example filename for an operator-created PostgreSQL dump |
| `straps_mongo_backup.archive` | MongoDB archive (`mongodump --archive`) |

Example commands

```bash
# Backup
pg_dump -h 127.0.0.1 -U admin straps_dev > straps_postgres_backup.sql
mongodump --uri="$MONGODB_URI" --archive=straps_mongo_backup.archive

# Restore
psql -h 127.0.0.1 -U admin straps_dev < straps_postgres_backup.sql
mongorestore --uri="$MONGODB_URI" --archive=straps_mongo_backup.archive
```
