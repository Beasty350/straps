# Analytics

| Data | Available metrics | Source |
| --- | --- | --- |
| Exercise | Reps, form score, load, duration, and angles | `UserRecap`, `session_summaries`, `raw_telemetry` |
| ROM | Current and extreme angles by joint and side | `rom_summary`, `rom_data` |
| Gait | Steps, cadence, step length, speed, symmetry, and stability | `gait_summary`, `gait_data` |
| HR | BPM, min/max/mean, and zones when input data is sufficient | `heart_rate_summary`, `heart_rate_samples` |
| Live Monitor | Activity classes and alarm records | `ActivityLog` |

Join recaps to MongoDB using `mongodbId`. Check session mode, units, missing values, and telemetry coverage before aggregation. XGBoost accuracy, precision, recall, and confusion matrix are pending. See [Testing](../technical/testing.md) for the scope of the synthetic checks.
