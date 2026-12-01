# API Reference

## Authentication

```
Scheme  : Session cookie (JWT HS256)
Cookie  : straps_session  (HttpOnly, SameSite=Lax, Secure when COOKIE_SECURE=true)
Lifetime: 8 hours
Public  : /api/login, /api/register/init, /api/register/verify,
          /api/auth/forgot, /api/auth/verify, /api/auth/reset, /api/recap/session
Other   : Valid session required. Missing or invalid sessions receive 401 {"success": false, "error": "Unauthorized"}
```

`requireRole()` checks the current role and account status in admin handlers. See [Security](security.md) for record-level authorization.

## Endpoints

**Auth**

| Method | Endpoint | Body / Query | Responseee |
| --- | --- | --- | --- |
| POST | `/api/register/init` | `email, password, name, role, customId, birthDate?, gender?` | 200 OTP sent; 400/409/429 |
| POST | `/api/register/verify` | `email, token` (OTP code) | 200 account created + cookie; 400/429 |
| POST | `/api/login` | `email, password` | 200 `{success, user}` + cookie; 401/403/429 |
| DELETE | `/api/login` | – | 200, cookie cleared |
| POST | `/api/auth/forgot` | `email` | 200 `{resetToken, requiresTOTP}` (same response shape) |
| POST | `/api/auth/verify` | `email`, `token` (email OTP or legacy account TOTP), `resetToken` | 200 `updateToken` valid for 5 minutes; 400/401/429 |
| POST | `/api/auth/reset` | `updateToken, newPassword` | 200; 400 |

**Users & links**

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/api/users?coachId=` | List users (clients assigned to the coach when given `coachId`) |
| GET | `/api/users/[id]` | User details |
| POST | `/api/coach/link-client` | Body `{coachId, clientId}`; 400/404 |
| POST | `/api/coach/unlink-client` | Same body. Removes the link. |

**Training menus**

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/api/menus` | Lists menus by role. Coaches see their own menus and Clients see their Coach's menus. |
| POST | `/api/menus` | Body `{name, exerciseList, clientId?}`; 401 if identity is missing |
| DELETE | `/api/menus?id=` | Delete a menu |
| GET | `/api/menus/[id]` | Menu details |
| POST | `/api/menus/complete` | Body `{menuId, userId}`. The handler returns success only. Training records completion when saving a recap and in a local browser list. |

**Recap**

| Method | Endpoint | Purpose |
| --- | --- | --- |
| POST | `/api/recap` | Body `{userId, menuId?, summary, rawPoseData}`; writes to MongoDB and PostgreSQL. Returns 500 if either write fails. |
| GET | `/api/recap` | Lists recaps. Coaches see their assigned Clients' recaps and Clients see their own. |
| DELETE | `/api/recap?id=` | Deletes the recap and associated MongoDB records |
| GET | `/api/recap/[id]` | Recap details. `?telemetry=true` includes raw data. |
| POST | `/api/recap/session` | Training, Free Style, ROM, Gait, and the demo. Body: `userId` and mode-specific data (`menuId`, `sessionSummary`, `rawPoseData`, `hrSamples`, `hrSummary`, `romData`, `romSummary`, `gaitData`, `gaitSummary`). Responseee: `{success, recapId, mongoId}`. |
| GET/DELETE | `/api/recap/session` | List and delete handlers. This path is on the public proxy allowlist for all methods. |
| POST | `/api/recap/llm` | Body `{recapId}`; Generates an LLM summary. Returns 404 when data is missing. |

**Monitor, feedback, admin**

| Method | Endpoint | Purpose |
| --- | --- | --- |
| POST | `/api/logs` | Body `{status, confidence, details}`; 401 if identity is missing |
| GET | `/api/logs` | List a user's logs |
| GET | `/api/feedback?userId=` | Get user feedback |
| POST | `/api/feedback` | Body `{userId, ratings, commentary}` (upsert, 1 per user) |
| GET | `/api/admin/track` | User statistics and list (ADMIN) |
| POST | `/api/admin/userrole` | Create a user `{name, email, password, role}`; 201/400/409 (ADMIN) |
| PATCH | `/api/admin/userrole` | Update `{id, status?, role?, password?}`; 400/404 (ADMIN) |
| DELETE | `/api/admin/userrole` | Delete `{id}`; 400/404 (ADMIN) |

CORS: `Access-Control-Allow-Origin: *` is set for `/api/*` in `next.config.ts`.

## Error Formats

Newer and admin routes

```json
{ "success": false, "error": "Error message" }
```

Older routes

```json
{ "error": "Error message", "details": "optional technical details" }
```

| Status | Meaning |
| --- | --- |
| 400 | Invalid input or missing required field |
| 401 | Missing session, invalid credentials, or incorrect code |
| 403 | Suspended account or insufficient role |
| 404 | Record missing |
| 409 | Duplicate ID or email |
| 429 | Too many attempts (rate limit) |
| 500 | Server error |

Error formats vary by route.
