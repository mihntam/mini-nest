# Spec: simplify the e2e test setup

**Status:** implemented on feat/test-support-simplification (layout revised by the author after review: no `test/support/`, no `boot-app.ts`)

## Problem

The current setup under `test/support/` is hard to follow. The logic for one concern is spread over many files, and state travels through `process.env` writes in several places.

Today: `database.ts` (eight loose functions), `global-setup.ts` (starts Postgres, builds a template database, migrates it), `test-app.ts` (`createTestApp`, `bootApp`), a per-file database copied from the template, a `TEST_POSTGRES_URL` reuse branch, and an `inject("databaseUrl")` hop.

Decision: `TEST_POSTGRES_URL` goes away. `pnpm test:e2e` always starts a container and needs a Docker daemon.

## Reference

`kimcuhoang/practical-nestjs/test`. Their shape:

```
globalSetup   start container once
test.setup.ts beforeAll: boot AppModule; afterAll: close; export { app, request }
*.e2e.ts      import { app, request } from "@test/test.setup"   (importing opts in)
jest          --runInBand, one shared database, each spec deletes its own rows
```

Two lessons carry over. A spec that imports `test.setup` gets the app; a spec that does not import it gets nothing, so no per-project config is needed. Everything runs serially against one database, so there is no template, no per-file database and no database bookkeeping.

## Diagrams

Before and after:

```
BEFORE (scattered)                       AFTER
-----------------------------            -----------------------------
test/support/                            test/
  global-setup.ts   +                      global.setup.ts   start container
  database.ts       |  all serve one       test.setup.ts     boot app, clear tables,
  test-app.ts       |  need: "a DB to                        export { app, request }
  test-app.e2e-spec +  test against"
  postgres-image.ts +
+ template DB, one DB per file
+ inject("databaseUrl")
+ TEST_POSTGRES_URL branch (removed)
```

One `pnpm test:e2e` run:

```
vitest starts
   |
   v
global.setup.ts (once)
   |- start Postgres container
   |- DATABASE_URL = container address
   '- return stop function ------------------+
   |                                         |
   v                                         |
 spec file 1            spec file 2          |   (serial,
 beforeAll: boot app    beforeAll: boot app  |    one shared DB)
 beforeEach: clear      beforeEach: clear    |
 tests...               tests...             |
 afterAll: close app    afterAll: close app  |
   |                                         |
   v                                         |
 run ends  <---------------------------------+
 stop container
```

Which specs import `test.setup`:

```
provision-user, list-users  -> import test.setup   (app ready)
users migrations drift test -> import test.setup   (DB already migrated)
migrations-on-boot          -> does NOT import     (makes and drops its own
                                                    empty DBs with pg Client,
                                                    builds its own testing module)
```

## Design

Two files do the work. There is no `test/support/` folder and no shared `bootApp()` helper.

```
test/
  global.setup.ts   once per run: start Postgres, make its URL available to workers
  test.setup.ts     once per spec file that imports it: boot app, clear tables, export { app, request }
```

The image name `postgres:19-alpine` is written in `global.setup.ts`. The compose drift test and `postgres-image.ts` are removed; keeping `docker-compose.yml` on the same image is a manual concern.

### `global.setup.ts`

```ts
export default async function setup() {
    const container = await new PostgreSqlContainer("postgres:19-alpine").withStartupTimeout(50_000).start();
    process.env["DATABASE_URL"] = container.getConnectionUri();
    return () => container.stop();
}
```

One variable, because teardown needs it. No migration step: the app applies pending migrations at boot under an advisory lock, so the first app boot migrates and later boots skip.

### `test.setup.ts`

```ts
beforeAll   build the testing module from AppModule, init, build the supertest agent
beforeEach  clear all table data
afterAll    close the app
export { app, request }
```

A spec reads `import { app, request } from "../../test.setup.js"` and calls `request.post("/users")`. A spec that needs rows first takes a repository with `app.get(getRepositoryToken(User))` in its own `beforeAll` inside the `describe` (never at module top level, since `app` exists only after the setup's `beforeAll`) and seeds with `insertMany` in `beforeEach`. `em` is not exported.

### `vitest.config.e2e.ts`

Add `fileParallelism: false`. `globalSetup` points at `test/global.setup.ts`.

### Specs that need something different

- **users migrations drift test:** imports `test.setup`, then asserts `app.get(MikroORM).schema.getUpdateSchemaSQL()` is empty against the migrated database.
- **migrations-on-boot spec:** needs empty databases and several apps at once, so it does not import `test.setup`. It creates and drops its own databases with a `pg` `Client`, taking the server address from `DATABASE_URL` with the database name swapped, and builds its own testing module. That second copy of `Test.createTestingModule(...)` is accepted: this spec tests app infrastructure. Helpers stay minimal: one `query` and one `boot`.
- **list-users and provision-user:** seed in `beforeEach`, since tables are cleared before each test.

### Deleted

The whole `test/support/` folder (`database.ts`, `test-app.ts`, `test-app.e2e-spec.ts`, `global-setup.ts`, `boot-app.ts`, `postgres-image.ts`), `test/infra/docker-compose.e2e-spec.ts`, and the template database concept.

## Assertion style

- HTTP status checks use the Nest `HttpStatus` enum, in both `.expect(HttpStatus.OK)` and `expect(res.status).toBe(HttpStatus.CREATED)`. No bare `200`, `201`, `400`, `409`.
- Boolean checks use `toBeTruthy()` / `toBeFalsy()`, not `toBe(true)`, `toBe(false)` or `toBeDefined()`.
- Arrange, Act, Assert order is kept and no assertion sits in the Arrange block. Blank lines are free: use them where they help reading, not by rule.

## Trade-offs

- Test files no longer run in parallel. 30 tests take about 8 seconds today, so the cost is small now and grows with the suite.
- Isolation between files depends on clearing tables, not on separate databases.
- `pnpm test:e2e` always needs a Docker daemon.

## Unverified, to check first during implementation

1. `orm.schema.clear()` in MikroORM 7 may also empty the `migrations` table. If it does, truncate an explicit table list instead.
2. `process.env` set in `globalSetup` must reach Vitest workers. If it does not, use `project.provide("databaseUrl", ...)` and `inject("databaseUrl")` in `test.setup.ts`.
3. `repository.insertMany` writes `createdAt` and `deletedAt` as the specs set them. If not, that spec takes `app.get(EntityManager)` itself.
4. `ormConfig()` reads `DATABASE_URL` at call time; confirm the drift test and `AppModule` both see the container URL.

## Acceptance

- `test/` holds `global.setup.ts` and `test.setup.ts` as setup files; there is no `test/support/`.
- `process.env` is assigned in `global.setup.ts` only (plus `DATABASE_URL` and `MIGRATIONS_RUN` inside the migrations-on-boot spec, which needs a different database and flag per boot).
- Existing e2e behaviour is unchanged: all current specs pass.
- A failing test still lets the container stop (check once by hand and record it in the ticket).
- `AGENTS.md` (commands and Tests sections) and the Tests section of `CODING_STANDARDS.md` describe the new setup and no longer mention `TEST_POSTGRES_URL`, `createTestApp`, `TestDatabase` or `TEMPLATE_DATABASE`.
- `pnpm check` passes and no comments are added to source or test code.

## Tickets

1. `global.setup.ts` and `test.setup.ts`; migrate `provision-user` and `list-users` specs to them; set `fileParallelism: false`.
2. Drift test on the migrated database; migrations-on-boot spec with its own `pg` client and testing module; delete the old support files and the compose drift test.
3. Update `AGENTS.md`, `CODING_STANDARDS.md` and ADR 0004 wording for the new test setup.
