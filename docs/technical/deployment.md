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
| HTTPS | Required for Web Bluetooth and camera access outside local development |
| LLM | Bifrost chat completions endpoint for LLM summaries |
| SMTP | Email relay for OTPs (default host is Brevo) |

## Local Development Setup

```bash
# 1. Get the code and enter the app directory
cd straps

# 2. Start PostgreSQL and MongoDB with Docker
docker compose up -d straps_postgres straps_mongo

# 3. Create the straps_app accounts in both databases (see below)
#    Obtain the local configuration from the project maintainer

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

Open the app and Prisma Studio using the addresses shown in the terminal.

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

Restore the PostgreSQL dump into the STRAPS database with the PostgreSQL client. Restore the MongoDB archive with the MongoDB restore tool. Use the database access details provided by the project maintainer.

## Production Setup (Docker Compose)

Services defined in `docker-compose.yml`

| Service | Image | Notes |
| --- | --- | --- |
| `straps_postgres` | postgres:16-alpine | Volume `postgres_data`. Local or SSH tunnel access only |
| `straps_mongo` | mongo:6.0 | Volume `mongo_data`. Local or SSH tunnel access only |
| `straps_web` | built from `Dockerfile` | `restart: always`, depends on both databases |

Setup commands

```bash
# 1. Set up Docker and Compose on the server and clone the code
# 2. Obtain the production configuration from the project maintainer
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
| `runner` | Runs as `nextjs`, copies `.next`, `public`, `node_modules`, and `prisma`. The entrypoint runs `prisma migrate deploy` then `npm run start`. |

### Prerequisites Before Starting the Web Service

- Prepare the application accounts and PostgreSQL schema. `depends_on` controls startup order. Wait for both databases before initializing the schema.
- Supply secrets at runtime. The current Dockerfile copies local configuration into the image. Remove that build dependency before supplying production secrets or publishing the image.
- The entrypoint runs `prisma migrate deploy` without a migrations folder and continues to `npm run start` even if migration fails. Check startup logs and schema readiness separately.
- The health check calls the health endpoint. That endpoint is missing and the proxy can return 401. The current probe fails only if `fetch` throws, so 401 or 404 can count as healthy. Configure a health endpoint and check HTTP status before relying on the probe for readiness.

### HTTPS & Reverse Proxy

Configure Nginx or Caddy to accept HTTPS using the deployment domain and its TLS certificate. Forward requests to the local web service. Pass through the original host, client IP, and request protocol. Allow up to 10 MB for recap uploads and a 300-second upstream read timeout for the summary route.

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

The workflow requires a Dockerfile change so the build can run from a clean checkout without local configuration. Deploy the resulting image with the runtime configuration provided by the project maintainer.

```bash
docker pull <user>/straps:arm64
```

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
4. Verify by signing in, opening the Client dashboard, running a short session, and confirming that the recap is saved.
```

## Troubleshooting Deployment

| Symptom | Cause | Solution |
| --- | --- | --- |
| Login succeeds but the session does not persist | Secure cookie over HTTP | Use HTTPS |
| Session signing fails | Missing runtime configuration | Check the private configuration and restart |
| Tables are missing | No migrations or schema push | See the migration note |
| Web service cannot reach the database | Missing `straps_app` account or incorrect host | Create the account and check that the database connection uses the service name (`straps_postgres`) |
| Container appears healthy but the app fails | Probe ignores HTTP status | Check startup logs, schema, and HTTP response |
| OTP email is missing | SMTP misconfigured | Check the mail relay configuration and the `[mailer]` logs |
| LLM summary times out | Endpoint slow or unreachable | Check the summary service configuration and adjust `proxy_read_timeout` |
| Build fails on Prisma Client | `generate` has not run | `npx prisma generate` |
| Camera or BLE is unavailable | Insecure context | Configure TLS |
