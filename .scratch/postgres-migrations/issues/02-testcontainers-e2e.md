# 02: E2E tests run on Postgres through Testcontainers

**What to build:** `createTestApp()` boots the real `AppModule` on a throwaway database copied from a migrated template, on a Postgres container started once per test run.

**Blocked by:** 01

**Status:** resolved

- [x] `testcontainers` and `@testcontainers/postgresql` are dev dependencies. `@mikro-orm/pglite` is removed and no test imports it.
- [x] `test/support/global-setup.ts` starts one container from the shared image constant, creates `template_base`, applies every migration to it, closes all connections to it, and calls `project.provide("databaseUrl", uri)`. It returns the teardown function that stops the container. No `global` variable and no separate teardown file.
- [x] `ProvidedContext` declares `databaseUrl: string`. `vitest.config.e2e.ts` registers `globalSetup` and drops the `PGLITE_DATA_DIR` env.
- [x] `createTestApp()` reads `inject("databaseUrl")`, runs `CREATE DATABASE test_<id> TEMPLATE template_base`, boots `AppModule` against it, and `close()` closes the app and drops the database.
- [x] Test files run in parallel without sharing rows.
- [x] The existing e2e tests (users and the migrations drift test) pass on Postgres. The drift test checks the template database.
- [x] A test that fails in the middle still lets the container stop. Check it once by hand and record the result in the ticket's comments.
- [x] `pnpm test:e2e`, `pnpm tsc --noEmit`, `pnpm lint` and `pnpm format:check` pass.

## Comments

- Failing-test check by hand: added a temporary spec that throws, ran `pnpm test:e2e`. The run failed with that test, and `docker ps` afterwards showed no `postgres` container from the run (only the Testcontainers ryuk reaper and the unrelated dev container). The spec was deleted.
- The shared image constant is `POSTGRES_IMAGE` in `test/support/postgres-image.ts`. Compose cannot import it, so `test/infra/docker-compose.e2e-spec.ts` asserts `docker-compose.yml` uses the same image.
- `src/mikro-orm.config.ts` default export is now a function `cliOrmConfig()`, because the module-level object threw on import when `DATABASE_URL` was unset (the globalSetup imports `ormConfig` before the URL exists). The MikroORM CLI accepts a function.
- The drift test passes `UserSchema` explicitly: MikroORM glob discovery of `.ts` schemas fails under Vitest on `.js` imports.
- `pnpm format:check` prints one existing warning (line over 120 chars in `list-users.e2e-spec.ts`), exit 0.
