# 02: E2E tests run on Postgres through Testcontainers

**What to build:** `createTestApp()` boots the real `AppModule` on a throwaway database copied from a migrated template, on a Postgres container started once per test run.

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] `testcontainers` and `@testcontainers/postgresql` are dev dependencies. `@mikro-orm/pglite` is removed and no test imports it.
- [ ] `test/support/global-setup.ts` starts one container from the shared image constant, creates `template_base`, applies every migration to it, closes all connections to it, and calls `project.provide("databaseUrl", uri)`. It returns the teardown function that stops the container. No `global` variable and no separate teardown file.
- [ ] `ProvidedContext` declares `databaseUrl: string`. `vitest.config.e2e.ts` registers `globalSetup` and drops the `PGLITE_DATA_DIR` env.
- [ ] `createTestApp()` reads `inject("databaseUrl")`, runs `CREATE DATABASE test_<id> TEMPLATE template_base`, boots `AppModule` against it, and `close()` closes the app and drops the database.
- [ ] Test files run in parallel without sharing rows.
- [ ] The existing e2e tests (users and the migrations drift test) pass on Postgres. The drift test checks the template database.
- [ ] A test that fails in the middle still lets the container stop. Check it once by hand and record the result in the ticket's comments.
- [ ] `pnpm test:e2e`, `pnpm tsc --noEmit`, `pnpm lint` and `pnpm format:check` pass.
