# Architecture

```mermaid
flowchart LR
    Camera[Kamera] --> Pose[Pose Landmarker di browser]
    Pose --> Engine[RehabCore / ROM / Gait / HAR]
    BLE[Sensor BPM BLE] --> UI[Halaman sesi]
    Engine --> UI
    UI --> Proxy[Next.js proxy dan Route Handlers]
    Proxy --> PG[(PostgreSQL)]
    Proxy --> Mongo[(MongoDB)]
    Proxy --> SMTP[SMTP OTP]
    Proxy --> LLM[Bifrost]
```

Browser memproses frame dan mengirim metrik atau ringkasan saat sesi disimpan. Penulisan sesi membuat ringkasan dan telemetri di MongoDB, lalu recap di PostgreSQL. Penyimpanan lintas database dapat gagal sebagian. Lihat [Database](database.md).

`proxy.ts` memeriksa JWT dan akses halaman berdasarkan peran. Handler admin memeriksa role dan status terbaru di database. Detail akses dan area perbaikan ada di [Security](security.md).

Jalur BLE yang tersedia mengirim sampel BPM untuk recap. Status jalur Vision–IMU dijelaskan di [IMU & Sequence ML](imu-sequence-ml.md).
