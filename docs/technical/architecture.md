# Architecture

```mermaid
flowchart LR
    Camera[Camera] --> Pose[Browser Pose Landmarker]
    Pose --> Engine[RehabCore / ROM / Gait / HAR]
    BLE[BLE heart rate sensor] --> UI[Session pages]
    Engine --> UI
    UI --> Proxy[Next.js proxy and Route Handlers]
    Proxy --> PG[(PostgreSQL)]
    Proxy --> Mongo[(MongoDB)]
    Proxy --> SMTP[SMTP OTP]
    Proxy --> LLM[Bifrost]
```

The browser processes frames and sends metrics or summaries when a session is saved. The server writes the summary and telemetry to MongoDB, then creates the recap in PostgreSQL. Writes across the two databases can fail partway through. See [Database](database.md).

`proxy.ts` verifies JWTs and applies page access rules by role. Admin handlers check the current role and account status in the database. See [Security](security.md).

BLE sends BPM samples for recaps. See [IMU & Sequence ML](imu-sequence-ml.md) for the status of the Vision–IMU pipeline.
