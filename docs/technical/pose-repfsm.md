# Pose & RepFSM

The STRAPS motion engine lives in `lib/pose` and `lib/rehab`. Pose estimation and metric calculation run in the browser. The server saves sessions and generates LLM summaries.

## 1. Pipeline Overview

```mermaid
flowchart LR
    CAM[Camera] --> MP[MediaPipe PoseLandmarker]
    MP --> LM[33 landmarks and world landmarks]
    LM --> PRE[Preprocessing: One-Euro, mean filter, speed and Z correction, normalization]
    PRE --> FEAT[computeFeatures: joint angles, visibility]
    FEAT --> RC[RehabCore + RepFSM]
    FEAT --> XG[XGBoost HAR]
    FEAT --> GA[GaitAnalyzer]
    FEAT --> ROM[ROM tracker]
    RC --> OUT1[Repetitions, form scores, feedback]
    XG --> OUT2[Standing / Sitting / Fall]
    GA --> OUT3[Gait metrics]
    ROM --> OUT4[Current / Min / Max]
```

| Stage | Component | Notes |
| --- | --- | --- |
| Pose detection | `@mediapipe/tasks-vision` PoseLandmarker | 33 landmarks per pose. Training, ROM, Gait, and Live Monitor use `VIDEO` mode with the GPU delegate. The browser loads WASM from a CDN and Pose Landmarker Full from Google Storage. |
| Smoothing | `OneEuroFilterManager` (minCutoff 0.8, beta 0.7, dCutoff 1.0), `MeanFilterManager` (window 3) | Reduces jitter |
| Correction | `SpeedThresholdCorrector`, `ZCorrector`, posture normalization | Stabilizes coordinates |
| Features | `computeFeatures()` in `RehabFSM.ts` | Elbow, shoulder, hip, knee, and ankle angles, plus visibility |
| Angles | `calculateAngle` / `angleDeg` | Three-point angle |

## 2. Supported Exercises (16)

| Category | Exercise | Counter (RepFSM) |
| --- | --- | --- |
| Upper body | Bicep Curl | `BicepCurlCounter` (left and right) |
| | Hammer Curl | `HammerCurlCounter` (left and right) + wrist position validation |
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

Exercise GIFs are available in `public/gif/`.

### Exercise Rules (`ExerciseRules.ts`)

Each exercise defines an `ExerciseConfig`.

| Property | Purpose |
| --- | --- |
| `name`, `category` | Name and category (upper, lower, or full body) |
| `phase_type` | Initial position, `start_down` or `start_up` |
| `detection` | Initial detection conditions such as static shoulder angle |
| `dynamic_angles` | Angle ranges by phase, e.g. `elbow_down: [140,180]`, `elbow_up: [0,85]` |
| `static_angles` | Angles that should stay fixed, e.g. shoulder at 15° |
| `requires_full_body`, `requires_front_view` | Full-body or front-facing requirements |
| `wrist_distance` | Wrist distance range, e.g. 0–0.3 for bicep curls |

Bicep curl example. Elbow angle is 140–180° down and 0–85° up. Shoulder angle is 0–30° down and 0–60° up.

## 3. Repetition Counter (FSM)

The base `RepFSM` has two states, **LOW** and **HIGH**.

| Parameter | Default | Meaning |
| --- | --- | --- |
| `minVis` | 0.6 | Minimum landmark visibility |
| `emaAlpha` | 0.25 | Exponential smoothing of the metric |
| `idleVelTh` | 0.5 | Speed below this threshold is idle |
| `idleMs` | 1000 | Reset to LOW after more than one second idle |
| `highHoldMs` | 110 | Minimum time in HIGH |
| `minRepMs` / `maxRepMs` | 500 / 12000 | Valid repetition duration |
| `minRomDeg` | 40 | Minimum ROM per repetition |

```mermaid
stateDiagram-v2
    [*] --> LOW
    LOW --> HIGH: isHigh() and extraValid()
    HIGH --> HIGH: hold time below highHoldMs
    HIGH --> LOW: isLow() - count a rep if duration and ROM are valid
    LOW --> LOW: reset cycle after idleMs
```

Each subclass implements `metric()`, `isLow()`, `isHigh()`, `extraValid()`, `evaluateFeedback()`.

## 4. RehabCore (Orchestrator)

| Function | Notes |
| --- | --- |
| `normalizeExerciseName()` | Maps UI exercise names to internal keys |
| `COUNTER_MAP` | Maps exercise keys to counter factories |
| `process(name, landmarks, worldLandmarks, frameTime)` | Compute features → validate exercise type → update counter → score form |
| `validateExerciseType()` | Warns and skips counting when movement does not match the selected exercise |
| `getReps()`, `reset()` | Get or reset the counts |

### Form Score

`RehabCore.process()` returns a score, joint deviations, and feedback. `formQuality` uses these thresholds.

| Score | Quality |
| --- | --- |
| ≥ 80 | Great Form |
| 50–79 | Moderate Form |
| < 50 | Poor Form |

Orientation validation can override the advice. When a deviation is detected, the engine suggests corrections or asks the user to follow the guide.

## 5. Human Activity Recognition (Live Monitor)

| Item | Value |
| --- | --- |
| Classes | `Standing`, `Sitting`, `Fall Detected` |
| Model | XGBoost, 600 trees (`public/models/xgb_activity_model.json`), evaluated in the browser by `XGBoostPredictor.predict(features)` |
| Flow | `HARCore.process()` → filter → normalization → `extractFeatures` → `predict` → `argmax` → label |
| Supporting rules | `isSitting` (mean knee angle < 110° and hip angle < 130°), `isStanding` (knee and hip angles > 150°) |
| Settings | `setFilterMode`, `enableOneEuroFilter`, `enableMeanFilter`, `enableSpeedThreshold`, `enableZCorrection`, `enablePostureNormalization` |
| Output | Status appears live. The monitor logs about every 60 seconds and immediately when the visual alarm triggers. |
| Alarm visual | With a safe zone configured, `Fall Detected` must persist for more than 10 seconds with over 70% of landmarks outside the zone. |

**[PENDING]** Add XGBoost training data, accuracy, precision/recall, and the confusion matrix when available.

## 6. Rehabilitation

### 6.1 ROM (Range of Motion)

| Item | Value |
| --- | --- |
| Joints | Shoulder, elbow, hip, knee, ankle |
| Side | Left and right |
| Data | `current`, `min`, `max` per joint and side (`ROMData`) |
| Function | `updateROM(joint, side, angle)`, `resetROM()` |
| Storage | Saving while recording sends `romSummary` (min/max per side) and `romData` (latest current/min/max) to `POST /api/recap/session`. |

### 6.2 Gait (`GaitAnalyzer`)

Construct `GaitAnalyzer(viewType = 'side', personHeightCm = 170)`. `update(landmarks, w, h, now)` returns `GaitMetrics`. `getDgiScore()` calculates the gait score.

| View | Metrics |
| --- | --- |
| **Side** (`side`) | stepCount, leftSteps, rightSteps, cadence, stepLengthCm, velocityMs, distanceM, kneeAngleL/R, hipAngle, ankleAngleL/R, dgiGaitScore |
| **Rear** (`rear`) | stepWidthCm, normalizedBaseSupport, symmetryIndex, spatialSymmetry, shoulderAlignmentDeg, pelvicObliquityDeg, lateralSwayCm, trunkSwayCm, centerLineDeviationCm, mediolateralInstability, pelvisDriftCm, comDeviationCm, stabilityScore |

Saving sends `gaitSummary` and the `gaitData` metrics object to `POST /api/recap/session`.

Centimeter scaling uses the person's height (`personHeightCm`, default 170 cm), so distances are estimates.

## 7. Heart Rate (BLE)

| Item | Value |
| --- | --- |
| API | Web Bluetooth |
| Device filter | GATT service `heart_rate` |
| Characteristic | `heart_rate_measurement` (notification) |
| Value | `value.getUint8(1)` → BPM |
| Storage | HR samples and an avg/min/max summary go to `POST /api/recap/session`. The server adds zone analysis and any sensor warning when samples and date of birth are available. |
| Requirements | Chrome/Edge, HTTPS or localhost |

`getUint8(1)` reads 8-bit HR. For 16-bit HR, check the format flag first.

## 8. Per-session Data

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

The shape follows `training/page.tsx` and `api/recap/session/route.ts`. The values are illustrative.

## 9. Engine Test Scripts

| Script | Purpose |
| --- | --- |
| `scripts/test_rehab_core.ts` | Exercises RehabCore |
| `scripts/test_har_core.ts` | Exercises HARCore |

Run `node --import tsx scripts/test_rehab_core.ts` or `node --import tsx scripts/test_har_core.ts` from the app root. See [Testing](testing.md#white-box-unit--scripts) for results and scope.
