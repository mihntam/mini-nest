# PostgreSQL, one ORM config, migrations that run at boot

Status: supersedes [ADR 0002](0002-per-module-migrations.md).

The app runs on PostgreSQL through `@mikro-orm/postgresql`, with `DATABASE_URL` as the only connection setting. `docker-compose.yml` starts a local `postgres:19-alpine`. `test/global.setup.ts` names the same image; nothing checks that the two agree, so change them together.

There is one MikroORM config (`src/mikro-orm.config.ts`), one `migrations` history table and no snapshot (`snapshot: false`). The module boundary is no longer config: migrations still live in `src/modules/<module>/persistence/migrations/`, and the CLI takes the target folder as `--path`. One glob (`*/persistence/migrations/!(*.d).{js,ts}`) finds the files of every module in `src` (TS) and in `dist` (JS), and MikroORM orders them by the timestamp in the file name, so history is a single sequence.

`scripts/migration.ts` backs `migration:generate` and `migration:create`. It rejects a `--path` that is not `src/modules/<module>/persistence/migrations`, a name that does not start with `<module>_`, and, for `generate`, any run while migrations are pending. `migration:up` and `migration:down` stay on the MikroORM CLI. `--path` only chooses where the file is written: the diff is always every entity against the live database. Because the diff sees all entities, it never drops another module's tables. The cost is that changing two modules at once produces one mixed migration. Nothing prevents this except the pending-migrations check, so the workflow is `migration:up`, change one module, `migration:generate`.

The app applies pending migrations in `OnApplicationBootstrap` of `AppModule` (`BootMigrations`). It takes a `pg_advisory_lock` on a dedicated connection, calls `migrator.up()` and releases the lock in `finally`, so instances starting together run each migration once. A failed migration stops the bootstrap and the app never listens. `MIGRATIONS_RUN=false` skips the step; the default is `true` in every environment.

E2E tests run on a real Postgres. A Vitest `globalSetup` (`test/global.setup.ts`) starts one container through Testcontainers and sets `DATABASE_URL`. Spec files run serially on that one database. A spec that imports `test/test.setup.ts` boots `AppModule`, clears all tables before each test and closes the app afterwards. The first app boot applies the migrations; later boots find nothing pending. The migrations-on-boot spec does not import `test.setup`: it creates and drops its own empty databases.

The earlier setup (a `template_base` database, `createTestApp()` copying a per-file database from it, parallel files, `TEST_POSTGRES_URL` reuse) is superseded by this one.

## Test data

Tables are cleared before each test, so each test seeds its own rows with factories in the test file, run in `beforeEach`. Named data sets are not built: `test/datasets/<name>.ts` would export `seed(em)`. Build one when a seed is slow or many files share it.

## Considered Options

- **Keep one config per module (ADR 0002).** Rejected: the module boundary inside the config made the setup rigid, and each context needed its own snapshot to avoid dropping other modules' tables.
- **Per-module history tables.** Rejected: one table and one ordered sequence is simpler, and `migrator.up()` runs everything in one call.
- **Keep PGlite.** Rejected: it differs from the production engine, and advisory locks are a Postgres feature.
- **Migrations applied by hand only.** Rejected: a developer or a deploy had to remember `migration:up`. `MIGRATIONS_RUN=false` keeps the out-of-band option.
- **A Postgres schema per module.** Still rejected as too heavy; revisit if modules need isolation in the database.

## Consequences

- Adding a module needs no change to `mikro-orm.config.ts`: its schemas come through `MikroOrmModule.forFeature` and its migrations through the glob.
- Constraint names (`uq_`, `idx_`, `fk_`, `ck_` + `<table>_<cols>`) are still written by hand in each schema.
- E2E and CI need a Docker daemon: `globalSetup` always starts a container.
- E2E files run serially, so the suite's time grows with the number of tests, and isolation between files comes from clearing tables.
- The boot migration opens its lock connection with a 5 s timeout, so an unreachable database fails the boot instead of hanging it.
- A database migrated before this ADR keeps its history in `mikro_orm_migrations`; renaming it to `migrations` once keeps the history.
- `migration:create` writes MikroORM's blank template (`select 1` in `up` and `down`), not empty bodies.
- No migration policy exists for `down` at boot: boot only runs `up`.
