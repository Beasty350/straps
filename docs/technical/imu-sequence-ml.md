# IMU & Sequence ML

## Current implementation

Training subscribes to `heart_rate_measurement` over Web Bluetooth. BPM can be stored in `raw_telemetry.heart_rate_samples` and summarized in `session_summaries.heart_rate_summary`. Live Monitor uses XGBoost with camera pose features.

| Research topic | Evidence in the checkout |
| --- | --- |
| Dual Polar Verity Sense fusion | IMU readings, inter-device synchronization, and pose fusion are pending |
| Autoencoder–BiGRU | Training code, weights, and inference are pending |
| Multiple Instance Learning | Bag construction, annotation, and evaluation pipelines are pending |

Documenting these research implementations requires code or artifacts covering sample schemas, time synchronization, datasets, evaluation splits, and results. See [Pose & RepFSM](pose-repfsm.md) for the current pipeline.
