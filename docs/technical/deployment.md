# Deployment

## Infrastructure Requirements

| Component | Version or requirement |
| --- | --- |
| Node.js | ≥ 20.9.0 for the installed Next.js version. The Dockerfile uses `node:20-alpine`. |
| npm | Bundled with Node 20 |
| PostgreSQL | 16 |
| MongoDB | 6.0 |
| Docker & Docker Compose | Current version |
| Server | Linux (x86_64 or ARM64) |
| Client browser | Current Chrome or Edge for Web Bluetooth, plus camera access and WebGL |
| HTTPS | Required for Web Bluetooth and camera access outside `localhost` |
| LLM | Bifrost chat completions endpoint for LLM summaries |
| SMTP | Email relay for OTPs (default host is Brevo) |

## Environment Variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | Yes | `postgresql://USER:PASS@HOST:5432/DB?schema=public` |
| `MONGODB_URI` | Yes | `mongodb://USER:PASS@HOST:27017/straps_sensor_data?authSource=straps_sensor_data` |
| `JWT_SECRET` | Yes | JWT signing and OTP HMAC key. Generate with `openssl rand -base64 48` |
| `COOKIE_SECURE` | Recommended | `true` when the site uses HTTPS |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | Yes | OTP delivery |
| `MAIL_FROM` | Yes | Sender address |
| `BIFROST_API_URL` | For LLM | Chat completions endpoint |
| `BIFROST_API_KEY` | For LLM | API key supplied at runtime |
| `BIFROST_MODEL` | For LLM | e.g. `gemma-4-12b-it-q8` |
| `NEXT_PUBLIC_API_URL` | Optional | API base URL for pages that read it. An empty value uses the application origin. |
| `MODEL_API_URL` | Test script only | Endpoint called by `scripts/test-llm.js`. |

The summary route reads `BIFROST_API_URL` and sends `BIFROST_API_KEY` in the header `x-api-key`.

Example `.env` with placeholder values

```env
DATABASE_URL="postgresql://straps_app:REPLACE_PASSWORD@localhost:5432/straps_dev?schema=public"
MONGODB_URI="mongodb://straps_app:REPLACE_PASSWORD@localhost:27017/straps_sensor_data?authSource=straps_sensor_data"
JWT_SECRET="replace-with-a-long-random-string"
COOKIE_SECURE=false
SMTP_HOST=smtp-relay.brevo.com
SMTP_PORT=587
SMTP_USER=...
SMTP_PASS=...
MAIL_FROM="STRAPS <no-reply@example.com>"
BIFROST_API_URL=https://llm.example.com/v1/chat/completions
BIFROST_API_KEY=...
BIFROST_MODEL=gemma-4-12b-it-q8
```

## Local Development Setup

```bash
# 1. Get the code and enter the app directory
cd straps

# 2. Start PostgreSQL and MongoDB with Docker
docker compose up -d straps_postgres straps_mongo

# 3. Create the straps_app accounts in both databases (see below)
#    Prepare .env with matching credentials

# 4. Install dependencies
npm ci
npm install --no-save --package-lock=false mongodb

# 5. Generate Prisma Client and create the tables
npx prisma generate
npx prisma db push          # see the migration note below

# 6. (Optional) seed these accounts: DEMO-GUEST, C00001, U00001
npx prisma db seed

# 7. Start the app
npm run dev                 # Next.js + Prisma Studio
```

The recap routes require `mongodb`, which is missing from `package.json`. The extra install command above is for local development.

Open the app at http://localhost:3000 and Prisma Studio at http://localhost:5555.

The Docker entrypoint runs `prisma migrate deploy`. The checkout has no `prisma/migrations` folder, so that command creates no tables. Generate and commit a migration with `npx prisma migrate dev --name init`, or use `prisma db push` for development initialization. Verify in your environment.

Compose initializes the database administrator as `admin`. The app uses `straps_app`. Create the application accounts and database or restore them from backup before starting the web service.

### Create Application Database Users

```sql
-- PostgreSQL
CREATE USER straps_app WITH PASSWORD 'REPLACE_PASSWORD';
GRANT ALL PRIVILEGES ON DATABASE straps_dev TO straps_app;
\c straps_dev
GRANT ALL ON SCHEMA public TO straps_app;
```

```js
// MongoDB shell
use straps_sensor_data
db.createUser({ user: "straps_app", pwd: "REPLACE_PASSWORD", roles: [{ role: "readWrite", db: "straps_sensor_data" }] })
```

### Restore Data from Backup

```bash
psql -h 127.0.0.1 -U admin straps_dev < straps_postgres_backup.sql
mongorestore --uri="mongodb://admin:PASS@127.0.0.1:27017/?authSource=admin" --archive=straps_mongo_backup.archive
```

## Production Setup (Docker Compose)

Services defined in `docker-compose.yml`

| Service | Image | Port | Notes |
| --- | --- | --- | --- |
| `straps_postgres` | postgres:16-alpine | 127.0.0.1:5432 | Volume `postgres_data`. Local or SSH tunnel access only |
| `straps_mongo` | mongo:6.0 | 127.0.0.1:27017 | Volume `mongo_data`. Local or SSH tunnel access only |
| `straps_web` | built from `Dockerfile` | 3000 | `restart: always`, depends on both databases |

Setup commands

```bash
# 1. Set up Docker and Compose on the server and clone the code
# 2. Prepare the untracked production .env and align the Compose environment
# 3. Start the databases, create the straps_app accounts, and initialize the schema
docker compose up -d straps_postgres straps_mongo

# 4. After meeting the prerequisites below, build and start the web service
docker compose up -d --build straps_web

# 5. Check status and logs
docker compose ps
docker compose logs -f straps_web
```

Multi-stage Dockerfile

| Stage | Action |
| --- | --- |
| `deps` | `npm ci`, `prisma generate` |
| `builder` | Copy the source, run `npm install mongodb zod ai ollama-ai-provider`, `npm run build` (`prisma generate && next build --webpack`), `npm prune --production` |
| `runner` | Runs as `nextjs`, copies `.next`, `public`, `node_modules`, `prisma`, and `.env`. Entrypoint runs `prisma migrate deploy` then `npm run start` on port 3000. |

### Prerequisites Before Starting the Web Service

- Prepare the application accounts and PostgreSQL schema. `depends_on` controls startup order. Wait for both databases before initializing the schema.
- Align Compose credentials and inject secrets at runtime. The Dockerfile currently copies `.env` into the image. Fix the build before supplying production secrets or publishing the image.
- The entrypoint runs `prisma migrate deploy` without a migrations folder and continues to `npm run start` even if migration fails. Check startup logs and schema readiness separately.
- The health check calls `/api/health`. The route is missing and the proxy can return 401. The current probe fails only if `fetch` throws, so 401 or 404 can count as healthy. Configure a health endpoint and check HTTP status before relying on the probe for readiness.

### HTTPS & Reverse Proxy

Put Nginx or Caddy in front of port 3000 with a TLS certificate, then set `COOKIE_SECURE=true`. Example Nginx configuration

```nginx
server {
  listen 443 ssl;
  server_name straps.example.com;
  ssl_certificate     /etc/letsencrypt/live/straps.example.com/fullchain.pem;
  ssl_certificate_key /etc/letsencrypt/live/straps.example.com/privkey.pem;

  client_max_body_size 10m;   # recap payloads can be several MB

  location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_read_timeout 300s;  # allow up to 300 seconds for the LLM route
  }
}
```

The rate limiter uses `X-Forwarded-For` to identify client IPs.

## CI/CD (GitHub Actions)

Workflow file `.github/workflows/docker-arm64.yml`

| Item | Value |
| --- | --- |
| Trigger | Push to `main` or manual dispatch (`workflow_dispatch`) |
| Runner | `ubuntu-24.04-arm` (native ARM64, no QEMU) |
| Steps | Checkout → Buildx → Login Docker Hub → Build & push |
| Tag | `<user>/straps:latest`, `<user>/straps:arm64` |
| Cache | GitHub Actions cache (`type=gha`) |
| Secrets | `DOCKER_HUB_USERNAME`, `DOCKER_HUB_TOKEN` |

The workflow needs a Dockerfile change because the GitHub Actions checkout lacks the `.env` file required by `COPY`. Run the following after building the image and making the databases reachable from the container.

```bash
docker pull <user>/straps:arm64
docker run -d --name straps_web -p 3000:3000 --env-file .env <user>/straps:arm64
```

Keep images containing secrets out of public registries. The current Dockerfile copies `.env` into the image.

## Operations

| Task | Command |
| --- | --- |
| View logs | `docker compose logs -f straps_web` |
| Restart web service | `docker compose restart straps_web` |
| Update version | `git pull && docker compose up -d --build straps_web` |
| Backup Postgres | `docker exec straps_postgres pg_dump -U admin straps_dev > backup.sql` |
| Backup Mongo | `docker exec straps_mongo mongodump -u admin -p PASS --authenticationDatabase admin --archive > backup.archive` |
| Prisma Studio | `npm run db:studio` |

## Rollback Plan

```
1. Before deployment, back up PostgreSQL and MongoDB and record the running image tag and commit.
2. If the new version fails:
   a. Restore the code:     git checkout <previous-commit>
      or pull the old tag: docker pull <user>/straps:<old-tag>
   b. Rebuild and start: docker compose up -d --build straps_web
3. If a database schema change caused the failure:
   a. Stop the web service:        docker compose stop straps_web
   b. Restore Postgres:    psql ... < backup.sql
   c. Restore Mongo:       mongorestore --archive=backup.archive --drop
   d. Run the previous code version that matches the restored schema.
4. Verify by signing in, opening /client, running a short session, and confirming that the recap is saved.
```

## Troubleshooting Deployment

| Symptom | Cause | Solution |
| --- | --- | --- |
| Login succeeds but the session does not persist | `COOKIE_SECURE=true` over HTTP | Use HTTPS or set false for local HTTP |
| `JWT_SECRET is not set` | Missing variable | Set the value in `.env` and restart |
| Tables are missing | No migrations or schema push | See the migration note |
| Web service cannot reach the database | Missing `straps_app` account or incorrect host | Create the account and check that `DATABASE_URL` uses the service name (`straps_postgres`) |
| Container appears healthy but the app fails | Probe ignores HTTP status | Check startup logs, schema, and HTTP response |
| OTP email is missing | SMTP misconfigured | Check `SMTP_*` and the `[mailer]` logs |
| LLM summary times out | Endpoint slow or unreachable | Check `BIFROST_*` and adjust `proxy_read_timeout` |
| Build fails on Prisma Client | `generate` has not run | `npx prisma generate` |
| Camera or BLE is unavailable | Insecure context | Configure TLS |
