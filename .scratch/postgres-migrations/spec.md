# Spec: PostgreSQL, one MikroORM config, migrations that run at boot

Status: ready-for-agent

## Problem Statement

The skeleton runs on embedded PGlite, with one MikroORM config per module (`moduleOrmConfigs`), one migration history table and one snapshot per module, and migrations applied by hand. That ties migration generation to the module boundary inside the config, which makes the setup rigid. It also differs from the production engine, and a developer must remember to run `migration:up` before starting the app.

## Solution

Move to PostgreSQL and make the module boundary a CLI input instead of config.

- One MikroORM config, one `migrations` table, no snapshot.
- Migrations still live next to their module. `migration:generate` and `migration:create` take the target folder with `--path`.
- The app applies pending migrations in `OnApplicationBootstrap` of `AppModule`, like TypeORM's `migrationsRun`.
- E2E tests run on a real Postgres started by Testcontainers.

This supersedes ADR 0002 (per-module migrations). Domain words follow `GLOSSARY.md`.

## User Stories

1. As a developer, I want the app to connect to PostgreSQL through `DATABASE_URL`, so that dev, test and production use the same engine.
2. As a developer, I want `docker compose up` to start a local Postgres that matches `.env`, so that I can run the app with one command.
3. As a developer, I want one MikroORM config for the whole app and the CLI, so that adding a module needs no change to a central config.
4. As a developer, I want `pnpm migration:generate --path <dir> -n <module>_<label>` to write a migration for the current entity-versus-database diff into `<dir>`, so that the file lands in the module that changed.
5. As a developer, I want `pnpm migration:create --path <dir> -n <module>_<label>` to write an empty migration with `up` and `down`, so that I can hand-write a data or SQL migration.
6. As a developer, I want the CLI to reject a `--path` outside `src/modules/<module>/persistence/migrations`, so that migrations cannot end up in the wrong place.
7. As a developer, I want the CLI to reject a name that does not start with the module's name and an underscore, so that the module is clear from the file name.
8. As a developer, I want `migration:generate` to refuse while migrations are pending, so that the diff never mixes old and new changes. This is the `migration:up` step of the workflow in code.
9. As a developer, I want `migration:generate` to write no file when there is no diff, so that empty migrations do not pile up.
10. As a developer, I want the full set of entities in every diff, so that the generator never emits `DROP TABLE` for other modules' tables.
11. As an operator, I want pending migrations applied before the app listens, so that a deploy needs no separate step.
12. As an operator, I want the app to exit with a non-zero code and not listen when a migration fails, so that a half-migrated app never serves traffic.
13. As an operator, I want `MIGRATIONS_RUN=false` to skip the boot migration (default `true`), so that I can run migrations out of band.
14. As an operator, I want several instances starting at once not to run the same migration twice, so that scaling out is safe. The `up()` call holds a `pg_advisory_lock`.
15. As a developer, I want migrations from every module to run in one order, sorted by file name timestamp, so that history is a single sequence.
16. As a developer, I want e2e tests to start Postgres through Testcontainers, so that no one starts a database by hand and CI needs only a Docker daemon.
17. As a developer, I want each test file to get its own database copied from a migrated template, so that files run in parallel without sharing state and without re-running migrations.
18. As a developer, I want a test that boots the app on an empty database with `MIGRATIONS_RUN=true`, so that the boot migration is proven. It also boots a second time (idempotent), boots with `MIGRATIONS_RUN=false` (no tables) and boots two apps at once (one history row per migration).
19. As a developer, I want the migrations drift test kept, so that a forgotten migration is caught.
20. As an AI agent, I want AGENTS.md and a new ADR to describe the workflow, so that generated code follows it.

## Implementation Decisions

**Config**
- Remove `moduleConfig()`, `moduleOrmConfigs`, `usersOrmConfig`, `--context` and the `.snapshot-*.json` files. One `ormConfig()` reads `DATABASE_URL`, uses `@mikro-orm/postgresql`, sets `snapshot: false` and `emit: "ts"`, and has `migrations.tableName: "migrations"`.
- Migration discovery: `migrations.path: "dist/modules"`, `pathTs: "src/modules"` and `glob: "*/persistence/migrations/!(*.d).{js,ts}"`. MikroORM picks `path` or `pathTs` itself (`preferTs` or TypeScript detection), so the config has no `isTs` branch. The same glob serves `start:prod` (JS), the CLI under `tsx` and Vitest (TS). MikroORM sorts the matched files by name, so the timestamp in the file name gives the order. It is not read from the class.
- Entities: the CLI uses a glob over `src/modules/**/persistence/*.schema.ts`. The app uses `autoLoadEntities` from `@mikro-orm/nestjs`, so a module registers its entities through `MikroOrmModule.forFeature`. The explicit `usersEntities` list is removed once nothing else uses it.
- `@mikro-orm/pglite` leaves `dependencies`. `@mikro-orm/postgresql` and `pg` come in.

**CLI**
- A script `scripts/migration.ts` replaces the raw `mikro-orm` calls for `migration:generate` and `migration:create`. `migration:up` and `migration:down` stay on the MikroORM CLI and use the same config.
- Guard, in order: `--path` matches `^src/modules/[a-z0-9-]+/persistence/migrations$` after normalising; `-n` is present and starts with `<module>_`; for `generate`, `hasPendingMigrations()` is false. Then `migrator.create(path, blank, false, name)`.
- `--path` only chooses where the file is written. The diff is always entities versus the live database.
- The workflow is `migration:up`, then change one module's domain and schema, then `migration:generate --path <that module's folder>`. Two modules changed together produce one mixed migration. Nothing in the code stops this, and the pending check is the only guard.

**Boot**
- `AppModule` implements `OnApplicationBootstrap`. When `MIGRATIONS_RUN !== "false"` it takes a `pg_advisory_lock` on a dedicated connection, calls `migrator.up()`, and releases the lock in `finally`. A thrown error stops the bootstrap, so Nest does not listen.
- The `MIGRATIONS_RUN` default is `true`. Tests set it to `false` except in the boot-migration test.

**Dev database**
- `docker-compose.yml` with a `postgres` service, a named volume and port 5432, matching `DATABASE_URL` in `.env`. The image tag is one constant shared with the Testcontainers setup.
- `.data/pglite` is deleted, and the existing `Migration20261126135233_users_initial.ts` stays as it is. No data moves.

**Tests**
- Vitest `globalSetup` starts one `postgres` container, creates `template_base`, runs the migrations into it, closes its connections and hands the base URL to workers with `project.provide("databaseUrl", uri)`. The container lives in a local variable of the setup function, which returns the teardown function that calls `container.stop()`. There is no `global` variable and no separate teardown file: `globalSetup` runs in the main Vitest process, so a global set there is not visible to test workers. Workers read the URL with `inject("databaseUrl")`, and the key is declared in `ProvidedContext`.
- `createTestApp()` runs `CREATE DATABASE test_<id> TEMPLATE template_base`, boots `AppModule` against it with `MIGRATIONS_RUN=false`, and `close()` closes the app and drops the database.
- Data sets, three tiers, lightest first. Only tiers 1 and 2 are built now.
  1. `template_base`: schema and any reference data the app needs.
  2. Factories in the test file, run in `beforeEach`.
  3. Named data sets (later): `test/support/datasets/<name>.ts` exports a `seed(em)` function. `createTestApp({ dataset })` copies from `template_<name>`, built lazily once under an advisory lock. Use it only when a seed is slow or shared by many files.

**Docs**
- New ADR (0004) supersedes ADR 0002: one config, CLI path, no snapshot, boot migration, tier 3 as a documented extension. Mark ADR 0002 as superseded.
- Update `AGENTS.md` commands and architecture sections, and the `.env` description.

## Testing Decisions

- E2E only, as before. Assert HTTP behaviour and database state, not config internals.
- New files: `test/support/global-setup.ts`, `test/modules/app/migrations-on-boot.e2e-spec.ts`. `test/modules/users/migrations.e2e-spec.ts` keeps its drift check against the template database.
- The CLI guard is covered by a unit test over the pure validation function (`test/**/*.spec.ts`, the first unit test in the repo).

## Settled Decisions

- `MIGRATIONS_RUN` defaults to `true` in every environment, production included.
- Postgres image: `postgres:19-alpine`, one constant shared by `docker-compose.yml` and the Testcontainers setup.
- New dependencies: `@mikro-orm/postgresql`, `pg`, and as dev dependencies `testcontainers` and `@testcontainers/postgresql`. `@mikro-orm/pglite` is removed.
- `pg_advisory_lock` wraps `migrator.up()` at boot.
- `users_initial` stays as written. `.snapshot-users.json` and `.data/pglite` are deleted. No data moves.
- Test data sets: only tiers 1 and 2 are built. Tier 3 is documented in the ADR.

## Out of Scope

- Tier 3 named data sets: documented, not built.
- A Postgres schema per module.
- Production rollout (managed Postgres, SSL, pool sizing, secrets).
- A warning when a diff touches another module's tables.
- Down-migration policy at boot (boot only runs `up`).

## Open Questions

Checked against the installed packages (`@mikro-orm/migrations` 7.2.11, `vitest` 4.1.12):

- `--path` reaches the file writer. `Migrator.create(path, ...)` passes it to `MigrationGenerator.generate`, which writes to `path` and creates the folder. With `snapshot: false` the diff is taken from the live database, as the workflow assumes. Still to verify in code: a blank `create` writes a file (the `diff.up.length === 0` early return must not skip it).
- Postgres URL for workers: `PostgreSqlContainer#getConnectionUri()` gives the URL. `globalSetup` calls `project.provide("databaseUrl", uri)` and test files read it with `inject("databaseUrl")`. This is Vitest's standard channel and does not need `pool: "forks"`. A `ProvidedContext` type declaration for the key is required.
- NestJS DI under Vitest works without SWC here: `pnpm test:e2e` passes 23/23 with the current config and `emitDecoratorMetadata`.
- The glob `*/persistence/migrations/!(*.d).{js,ts}` must descend into several module folders and skip `.d.ts` files. Verify with a real `migration:up` against `src` (through `tsx`) and against `dist` after `pnpm build`.
