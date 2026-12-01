# Security

## Existing controls

- Login uses an HS256 JWT in an HttpOnly, SameSite=Lax cookie. `COOKIE_SECURE` enables the Secure attribute.
- Registration and password reset use email OTPs. OTP and rate-limit state live in process memory. Password reset accepts TOTP for legacy accounts that have enabled it.
- The proxy checks JWTs on protected routes. Admin handlers check the current role and account status in the database.

## Remediation priorities

| Area | Defensive action |
| --- | --- |
| Access | Validate registration roles on the server. Derive identity from the session and check record ownership. Apply authentication requirements to each session storage method. |
| Secrets | Remove the hardcoded key fallback and rotate exposed credentials. Supply secrets at runtime and exclude `.env` from the build context. |
| OTP | Use shared storage with expiry when running multiple instances. |
| Session data | Limit access to recaps, telemetry, test results, and backups. Use synthetic data in public reports and contributions. |

The checkout does not establish data retention, ownership, consent, or compliance status. Production review should cover data handling and the summary provider. See [Deployment](deployment.md) for operational details.
