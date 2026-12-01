# Pose & RepFSM

Dokumen ini menjelaskan mesin analisis gerakan STRAPS (`lib/pose`, `lib/rehab`). Estimasi pose dan perhitungan metrik berjalan **di browser**. Penyimpanan hasil sesi dan ringkasan LLM berjalan di server.

## 1. Pipeline Umum

```mermaid
flowchart LR
    CAM[Kamera] --> MP[MediaPipe PoseLandmarker]
    MP --> LM[33 landmark + world landmark]
    LM --> PRE[Pra-pemrosesan: One-Euro, Mean, Speed, Z-correction, normalisasi]
    PRE --> FEAT[computeFeatures: sudut sendi, visibilitas]
    FEAT --> RC[RehabCore + RepFSM]
    FEAT --> XG[XGBoost HAR]
    FEAT --> GA[GaitAnalyzer]
    FEAT --> ROM[ROM tracker]
    RC --> OUT1[Repetisi, skor form, umpan balik]
    XG --> OUT2[Standing / Sitting / Fall]
    GA --> OUT3[Metrik gait]
    ROM --> OUT4[Current / Min / Max]
```

| Tahap | Komponen | Keterangan |
| --- | --- | --- |
| Deteksi pose | `@mediapipe/tasks-vision` PoseLandmarker | 33 landmark per pose. Halaman Training, ROM, Gait, dan Live Monitor memakai mode `VIDEO` dengan delegasi GPU. Browser memuat WASM dari CDN dan model Pose Landmarker Full dari Google Storage. |
| Penghalusan | `OneEuroFilterManager` (minCutoff 0.8, beta 0.7, dCutoff 1.0), `MeanFilterManager` (window 3) | Mengurangi jitter |
| Koreksi | `SpeedThresholdCorrector`, `ZCorrector`, normalisasi postur | Menstabilkan koordinat |
| Fitur | `computeFeatures()` di `RehabFSM.ts` | Sudut siku, bahu, pinggul, lutut, pergelangan kaki, visibilitas |
| Sudut | `calculateAngle` / `angleDeg` | Sudut tiga titik |

## 2. Latihan yang Didukung (16)

| Kategori | Latihan | Counter (RepFSM) |
| --- | --- | --- |
| Upper body | Bicep Curl | `BicepCurlCounter` (kiri & kanan) |
| | Hammer Curl | `HammerCurlCounter` (kiri & kanan) + validasi posisi pergelangan |
| | Overhead Press | `OverheadPressCounter` |
| | Lateral Raises | `LateralRaiseCounter` |
| | Front Raise | `FrontRaiseCounter` |
| | Up Right (Upright Row) | `UpRightCounter` |
| | High Pull | `HighPullCounter` |
| Lower body | Squat | `SquatCounter` |
| | Sumo Squat | `SumoSquatCounter` |
| | Deadlift | `DeadliftCounter` |
| | Sumo Deadlift | `SumoDeadliftCounter` |
| | Lunges | `LungeCounter` |
| | Side Lunges | `SideLungesCounter` |
| Full body | Dumbbell Thruster | `DumbbellThrusterCounter` |
| | Dumbbell Push Clean Jerk | `DumbbellPushCleanJerkCounter` |
| | Dumbbell Push Jerk | `DumbbellPushJerkCounter` |

Ilustrasi GIF tersedia di `public/gif/`.

### Aturan latihan (`ExerciseRules.ts`)

Tiap latihan memiliki `ExerciseConfig`:

| Properti | Fungsi |
| --- | --- |
| `name`, `category` | Nama dan kategori (upper/lower/full body) |
| `phase_type` | `start_down` atau `start_up` (posisi awal) |
| `detection` | Syarat deteksi awal (mis. sudut bahu statis) |
| `dynamic_angles` | Rentang sudut tiap fase, mis. `elbow_down: [140,180]`, `elbow_up: [0,85]` |
| `static_angles` | Sudut yang harus tetap, mis. bahu 15° |
| `requires_full_body`, `requires_front_view` | Syarat tubuh penuh / menghadap kamera |
| `wrist_distance` | Rentang jarak pergelangan (mis. bicep curl 0–0.3) |

Contoh Bicep Curl: siku turun 140–180°, siku naik 0–85°, bahu 0–30° (turun) dan 0–60° (naik).

## 3. Penghitung Repetisi (FSM)

Kelas dasar `RepFSM` memiliki dua status: **LOW** dan **HIGH**.

| Parameter | Default | Arti |
| --- | --- | --- |
| `minVis` | 0.6 | Visibilitas minimum landmark |
| `emaAlpha` | 0.25 | Penghalusan eksponensial metrik |
| `idleVelTh` | 0.5 | Kecepatan di bawah ini dianggap diam |
| `idleMs` | 1000 | Diam > 1 detik → reset ke LOW |
| `highHoldMs` | 110 | Lama minimal bertahan di HIGH |
| `minRepMs` / `maxRepMs` | 500 / 12000 | Durasi valid satu repetisi |
| `minRomDeg` | 40 | ROM minimal satu repetisi |

```mermaid
stateDiagram-v2
    [*] --> LOW
    LOW --> HIGH: isHigh() dan extraValid()
    HIGH --> HIGH: tahan kurang dari highHoldMs
    HIGH --> LOW: isLow() - hitung rep bila durasi dan ROM valid
    LOW --> LOW: idle melebihi idleMs (reset siklus)
```

Setiap subclass menerapkan `metric()`, `isLow()`, `isHigh()`, `extraValid()`, `evaluateFeedback()`.

## 4. RehabCore (Orkestrator)

| Fungsi | Keterangan |
| --- | --- |
| `normalizeExerciseName()` | Menyamakan nama latihan dari UI ke kunci internal |
| `COUNTER_MAP` | Memetakan kunci latihan ke factory counter |
| `process(name, landmarks, worldLandmarks, frameTime)` | Hitung fitur → validasi jenis latihan → update counter → skor form |
| `validateExerciseType()` | Jika gerakan tidak sesuai latihan terpilih, kembalikan peringatan dan **tidak** menghitung repetisi |
| `getReps()`, `reset()` | Ambil/reset hitungan |

### Skor form

Keluaran `RehabCore.process()` mencakup skor, deviasi per sendi, dan umpan balik. `formQuality` memakai ambang berikut.

| Skor | Kualitas |
| --- | --- |
| ≥ 80 | Great Form |
| 50–79 | Moderate Form |
| < 50 | Poor Form |

Validasi orientasi dapat mengganti pesan saran. Saat ada deviasi, engine memberi petunjuk perbaikan gerakan atau meminta pengguna mengikuti panduan.

## 5. Human Activity Recognition (Live Monitor)

| Item | Nilai |
| --- | --- |
| Kelas | `Standing`, `Sitting`, `Fall Detected` |
| Model | XGBoost, 600 tree (`public/models/xgb_activity_model.json`), dievaluasi di browser oleh `XGBoostPredictor.predict(features)` |
| Alur | `HARCore.process()` → filter → normalisasi → `extractFeatures` → `predict` → `argmax` → label |
| Aturan bantu | `isSitting` (lutut rata-rata < 110° dan pinggul < 130°), `isStanding` (lutut > 150° dan pinggul > 150°) |
| Pengaturan | `setFilterMode`, `enableOneEuroFilter`, `enableMeanFilter`, `enableSpeedThreshold`, `enableZCorrection`, `enablePostureNormalization` |
| Keluaran | Status tampil langsung. Monitor mengirim log sekitar setiap 60 detik dan segera saat alarm visual terpicu. |
| Alarm visual | Pemantauan memakai zona aman. Kondisi `Fall Detected` dengan lebih dari 70% landmark di luar zona harus bertahan lebih dari 10 detik. |

> **[ISI MANUAL]** Data latih, akurasi, precision/recall, dan confusion matrix model XGBoost tidak ada di repository. Tambahkan bila tersedia.

## 6. Rehabilitasi

### 6.1 ROM (Range of Motion)

| Item | Nilai |
| --- | --- |
| Sendi | Bahu, siku, pinggul, lutut, pergelangan kaki |
| Sisi | Kiri dan kanan |
| Data | `current`, `min`, `max` per sendi/sisi (`ROMData`) |
| Fungsi | `updateROM(joint, side, angle)`, `resetROM()` |
| Penyimpanan | Tombol simpan saat perekaman mengirim `romSummary` (min/max per sisi) dan `romData` (current/min/max terakhir) ke `POST /api/recap/session`. |

### 6.2 Gait (`GaitAnalyzer`)

Konstruktor `GaitAnalyzer(viewType = 'side', personHeightCm = 170)`; `update(landmarks, w, h, now)` mengembalikan `GaitMetrics`; `getDgiScore()` menghitung skor gait.

| Tampilan | Metrik |
| --- | --- |
| **Samping** (`side`) | stepCount, leftSteps, rightSteps, cadence, stepLengthCm, velocityMs, distanceM, kneeAngleL/R, hipAngle, ankleAngleL/R, dgiGaitScore |
| **Belakang** (`rear`) | stepWidthCm, normalizedBaseSupport, symmetryIndex, spatialSymmetry, shoulderAlignmentDeg, pelvicObliquityDeg, lateralSwayCm, trunkSwayCm, centerLineDeviationCm, mediolateralInstability, pelvisDriftCm, comDeviationCm, stabilityScore |

Tombol simpan mengirim `gaitSummary` dan objek metrik `gaitData` ke `POST /api/recap/session`.

Skala cm bergantung pada tinggi badan (`personHeightCm`, default 170 cm) sehingga hasil adalah estimasi.

## 7. Heart Rate (BLE)

| Item | Nilai |
| --- | --- |
| API | Web Bluetooth |
| Filter perangkat | Layanan GATT `heart_rate` |
| Karakteristik | `heart_rate_measurement` (notifikasi) |
| Nilai | `value.getUint8(1)` → BPM |
| Penyimpanan | Sampel HR dan ringkasan (avg/min/max) dikirim ke `POST /api/recap/session`. Server menambahkan analisis zona dan peringatan sensor jika sampel serta tanggal lahir tersedia. |
| Syarat | Chrome/Edge, HTTPS atau localhost |

> Catatan teknis: pembacaan `getUint8(1)` hanya benar bila perangkat memakai format HR 8-bit. Perangkat berformat 16-bit memerlukan pembacaan flag terlebih dahulu.

## 8. Data yang Dihasilkan Per Sesi

```json
{
  "exerciseName": "Squat",
  "repsDone": 10,
  "correctReps": 8,
  "repsImprovement": 0,
  "weight": 20,
  "score": 86,
  "ui_summary": { "total_frames": 1450, "duration_seconds": "48.3" },
  "precalculatedMetrics": {
    "jointStats": [
      { "name": "Left Knee", "min": 82, "max": 168, "avgUp": 165, "avgDown": 90 }
    ]
  }
}
```

(Struktur diambil dari kode `training/page.tsx` dan `api/recap/session/route.ts`; nilai di atas hanya ilustrasi.)

## 9. Skrip Uji Engine

| Skrip | Fungsi |
| --- | --- |
| `scripts/test_rehab_core.ts` | Menguji RehabCore |
| `scripts/test_har_core.ts` | Menguji HARCore |

Jalankan dari root aplikasi dengan `node --import tsx scripts/test_rehab_core.ts` atau `node --import tsx scripts/test_har_core.ts`. Hasil dan batas cakupan tercatat di [Pengujian Fungsional](testing.md#white-box-unit--skrip).
