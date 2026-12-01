# Business Logic

## ROM, heart rate, and scoring

| Metric | Implemented rule |
| --- | --- |
| ROM | Joint angles come from landmarks. Reset reinitializes measurement statistics. Reference-posture zero-offset calibration is pending. |
| HR zones | With samples and a birth date, the server estimates maximum HR as `208 - 0.7 × age`. Thresholds are 40%, 60%, 75%, 85%, and 95%. A sample below 40% triggers a sensor warning. |
| Time in zone | Estimated as sample count divided by 60. Interpretation depends on the sample rate. |
| Form score | Exercise score from 0 to 100. Great Form starts at 80, Moderate Form spans 50–79, and Poor Form is below 50. |
| Gait score | The DGI heuristic is bounded from 0 to 3. A combined 0–100 mobility score is pending. |

HR zones are used in session summaries. Define clinical intensity limits and stop criteria in the assessment protocol.
