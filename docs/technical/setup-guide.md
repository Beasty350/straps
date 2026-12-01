# Setup Guide

Run commands from the repository root. Use Node.js 20.9 or later for the installed Next.js version, npm, and Docker Compose for local databases. The runtime and active scripts use JavaScript or TypeScript. A Python environment is pending.

1. Run `docker compose up -d straps_postgres straps_mongo`.
2. Create application database accounts using [Deployment](deployment.md#create-application-database-users) and obtain the local configuration from the project maintainer. Use local hosts when running the app outside Compose.
3. Install dependencies and initialize the development schema.

```bash
npm ci
npm install --no-save --package-lock=false mongodb
npx prisma generate
npx prisma db push
npx prisma db seed
npm run dev
```

The extra MongoDB install is required because the code imports the driver and the manifest omits it. Seeding local data is optional. Open `http://localhost:3000`. See [Troubleshooting](troubleshooting.md) for build or connection errors.
