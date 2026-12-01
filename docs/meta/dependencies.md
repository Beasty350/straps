# Dependencies

| Component | Purpose | Version and metadata source |
| --- | --- | --- |
| Next.js, React, TypeScript | Web application | `package.json`, `package-lock.json` |
| Prisma, PostgreSQL | Relational data | Manifest, Prisma schema, Compose |
| MongoDB and Node.js driver | Session summaries and telemetry | Compose, Dockerfile, setup guide |
| MediaPipe Tasks Vision | Browser pose estimation | Manifest and asset URLs in the session pages |
| Nodemailer, jose, jsonwebtoken, bcrypt | Email and authentication | Manifest and lockfile |
| XGBoost JSON | Live Monitor inference | `public/models/xgb_activity_model.json` |
| Bifrost and SMTP relay | Summaries and OTP delivery | Runtime configuration |

Consult installed package metadata for licenses by version. Dataset provenance and licensing for model and project assets still need confirmation. See [License](license.md).
