# 01: Base test setup (`global.setup.ts`, `test.setup.ts`)

**What to build:** the two-file e2e setup from `../spec.md`. A spec that imports `test.setup.ts` gets a booted app on a Postgres container, with tables cleared before each test. `provision-user` and `list-users` move onto it.

**Blocked by:** none

**Status:** resolved

- [x] `test/global.setup.ts` starts one `PostgreSqlContainer("postgres:19-alpine")`, sets `DATABASE_URL` to its URI, and returns a function that stops it. No template database, no migration step, no `TEST_POSTGRES_URL`.
- [x] There is no shared boot helper: `test.setup.ts` builds the testing module itself.
- [x] `test/test.setup.ts` registers `beforeAll` (boot, supertest agent), `beforeEach` (clear all table data without removing the `migrations` history) and `afterAll` (close), and exports `{ app, request }`.
- [x] `vitest.config.e2e.ts` sets `fileParallelism: false`.
- [x] `provision-user.e2e-spec.ts` and `list-users.e2e-spec.ts` import from `test.setup.js`, use `request` directly and seed through a repository taken with `app.get(getRepositoryToken(User))` in the spec's own `beforeAll`, using `insertMany`. `list-users` seeds per test.
- [x] Check the unverified items in the spec (`clear()` vs the `migrations` table, env reaching workers, `insertMany` with `createdAt`/`deletedAt`) and record each result under Comments.
- [x] Assertions in the two migrated specs follow the style rule in `../spec.md`: status checks use the Nest `HttpStatus` enum (`HttpStatus.CREATED`, not `201`), booleans use `toBeTruthy()` / `toBeFalsy()`. Blank lines are not enforced.
- [x] A failing test still lets the container stop; check by hand and record it.
- [x] `pnpm test:e2e`, `pnpm tsc --noEmit`, `pnpm lint` and `pnpm format:check` pass. No comments in source or test code.

## Comments

### Implementation results (ticket 01)

- `schema.clear()` vs `migrations`: `orm.schema.clear()` leaves the `migrations` table intact (1 row still present after clear in `beforeEach`). No explicit table list needed.
- Env reaching workers: `process.env.DATABASE_URL` set in `globalSetup` is visible in the worker (probe printed the container URI). No `provide`/`inject` needed.
- `insertMany` with `createdAt`/`deletedAt`: written as set; list-users ordering/total and deleted-user assertions pass.
- `ormConfig()` reads `DATABASE_URL` at call time: AppModule boots against the container URL (specs pass).
- Failing test and container: a temporary probe spec with a failing assertion failed the run; the number of running containers was the same before and after (2 -> 2, the 2 belonging to other sessions), so the Testcontainers Postgres was stopped. Probe spec removed.
- Checks: the two migrated specs pass (22 tests); lint and format:check pass. `tsc --noEmit` and the other e2e specs (`migrations.e2e-spec.ts`, `migrations-on-boot.e2e-spec.ts`, `test-app.e2e-spec.ts`) still use `inject("databaseUrl")` / `database.ts` / `test-app.ts`, which the new global-setup no longer provides; that is ticket 02's scope (tsc reports 3 errors there).

- Update: committed together with ticket 02 as 6d7aa9b so the pre-commit hook passes; tsc, pnpm test:e2e (30 tests) and the hook all pass now.
