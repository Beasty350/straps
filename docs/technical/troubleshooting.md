# Troubleshooting

| Symptom | What to check |
| --- | --- |
| Build stops at the MongoDB import | Confirm the driver is present and compatible with the runtime. See [Setup Guide](setup-guide.md). |
| Docker rejects `COPY .env` | Inspect the build and configure secrets to be injected at runtime. |
| Login fails or the session disappears | Check `JWT_SECRET`, HTTPS and `COOKIE_SECURE`, account status, and PostgreSQL connectivity. |
| OTP fails | Check SMTP, sender, expiry, and whether a different app instance handled verification. |
| Camera feed is blank | Check the secure context, device permissions, WebGL, and access to the model CDN. |
| Recap fails | Check route logs, both databases, and user/menu references. Check for partial writes. |
| Summary fails | Check Bifrost settings, exercise data, and service response time. |
| Container looks healthy but the app fails | Check HTTP status and schema readiness. The built-in probe detects fetch failures only. |

Redact tokens, credentials, user details, and private telemetry before sharing logs.
