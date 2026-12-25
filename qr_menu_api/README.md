# QR menu API

NestJS API for the multi-restaurant QR menu. The plan lives in [docs/plans/api-v1.md](../docs/plans/api-v1.md).

## Develop and test

You need Node 22.18 or newer (Prisma 8 requires it) and Docker.

1. Start Postgres from the repository root: `docker compose up -d db`.
2. In `qr_menu_api/`, install dependencies: `npm ci`.
3. Copy `.env.example` to `.env`. The app and the Prisma CLI read `DATABASE_URL` from it.
4. Apply the migrations to the development database: `npm run db:migrate`.
5. Start the API with reload: `npm run start:dev`. Check it with `curl localhost:3000/health`.

Run the checks that CI runs:

```sh
npm run lint:check
npm test            # unit tests, no database
npm run test:e2e    # HTTP tests against a real Postgres
npm run build
```

The HTTP tests use the database in `TEST_DATABASE_URL`, by default `qrmenu_test` on the compose Postgres. Jest creates it if it is missing and applies the migrations before the first test. Helpers in `test/` boot the app (`bootApp`) and empty every table (`resetDatabase`).

To check a running API from the outside, run `../scripts/smoke.sh http://localhost:3000`.

## Change the database

1. Edit the contract in `src/prisma/contract.prisma`.
2. Regenerate `contract.json` and `contract.d.ts`: `npm run db:emit`.
3. Write the migration: `npm run db:plan -- --name add-tables`. Review the new folder under `migrations/app/`.
4. Apply it to the development database: `npm run db:migrate`.
5. Commit the contract, the emitted files, and the migration.

`npm run db:status` shows which migrations the database has applied. On deploy, `scripts/server-deploy.sh` runs `npm run db:deploy` from the new image before it replaces the running container. A failed migration stops the deploy, and the old container keeps serving.
