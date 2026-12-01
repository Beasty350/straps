# Code Style

## TypeScript and React

Follow the conventions in nearby modules. Use explicit types for cross-module contracts, validate request bodies on the server, and document measurement units. Use the App Router and keep browser inference separate from server-side writes.

## Checks

Run `npm run lint`. Run `npm run build` when dependencies and local configuration are available. Regenerate the Prisma client from `prisma/schema.prisma` after schema changes.

A Python pipeline is pending. A contribution that adds Python should include environment setup, linting rules, and test commands.
