# Codebase Guide

| Location | Contents |
| --- | --- |
| [app](../../app) | App Router, Client/Coach/Admin pages, and Route Handlers in `app/api` |
| [lib/pose](../../lib/pose) | Feature extraction, filters, exercise rules, FSM, and XGBoost inference |
| [lib/rehab](../../lib/rehab) | Gait analysis |
| [lib/helper](../../lib/helper) | SMTP, OTP, rate limiting, and utilities |
| [prisma](../../prisma) | PostgreSQL schema, seed, and generated client |
| [public/models](../../public/models) | XGBoost model artifact |
| [scripts](../../scripts) | Verification scripts and data utilities |
| [proxy.ts](../../proxy.ts) | Page and API access gateway |

For feature changes, trace the calling page, handler, and storage schema in that order. Regenerate the Prisma client when models change. See [API Reference](api-reference.md) for routes.
