# 02: Persistence foundation and an empty Users module with its initial migration

**What to build:** A developer can create and apply migrations for the Users context, one module at a time, on embedded PGlite with no database server. The app boots against a persistent local database. A test harness gives each e2e file a fresh in-memory database built from the real migrations, and a drift test fails when the User schema and its migrations disagree. The Users module exists with its fixed layout but has no slices yet. See spec § Shared, § Users context, § Validation, § Persistence and migrations, and § Testing Decisions (Seam 2). Follow ADR 0001 and ADR 0002, and use `GLOSSARY.md` terms (User, Deleted User).

**Blocked by:** 01

**Status:** resolved

- [x] The shared kernel has a framework-free abstract base entity: `id` (UUID v7, assigned at construction), `createdAt`, `updatedAt`, and a nullable `deletedAt`.
- [x] Shared persistence has an abstract base `EntitySchema`, registered in the entity list. Child schemas extend it, inherit its columns (no base table is created) and inherit a `softDelete` filter (on by default, `deletedAt: null`, `name` set). A shared `withDeleted` options constant turns that filter off.
- [x] The Users module folder has `contracts/` (empty), `domain/` (User: email lower-cased by the domain, plus displayName), `persistence/` (User schema, an entity-list index and `migrations/`) and `features/`. The module file is the composition root, and `AppModule` imports it.
- [x] The User schema declares a partial unique constraint named `uq_users_email`, live rows only.
- [x] MikroORM runs on the PGlite driver. The data directory defaults to `.data/pglite` (gitignored; parent folders created as needed) and can be overridden by env (tests use `memory://`).
- [x] The root MikroORM config exports one config per module: `contextName` users, entities = base + Users entities, migrations path = the module's migrations folder, `tableName` `mikro_orm_migrations_users`, `emit: "ts"`.
- [x] Package scripts wrap `migration:create --context <module> -n <module>_<label>` (generated against `memory://`) and `migration:up --context <module>`. Migrations never run at boot.
- [x] The Users initial migration and its snapshot are committed. `migration:create` and `migration:up --context users` both succeed.
- [x] `StandardSchemaValidationPipe` is bound globally as `APP_PIPE`, so test apps get it too.
- [x] The e2e harness builds the real `AppModule` on a fresh `memory://` PGlite per test file, runs the real Users migrations, and exposes the `EntityManager` so tests can seed data.
- [x] Drift test: after the Users migrations run on `memory://`, the schema-update SQL for the users context is empty.
- [x] `pnpm build`, `pnpm lint`, the type-check and both test commands pass. `node dist/main.js` boots after migrating.
- [x] Check these unverified points and record each answer in a `## Comments` section on this ticket. **Stop and ask** if one fails: (a) the per-context migrations `tableName` works; (b) whether the CLI needs `tsx` (add it only if so); (c) whether primary key names can be configured cleanly per entity (otherwise keep the default).

## Comments

**Unverified points (all checked on MikroORM 7.2.11, PGlite driver):**

- (a) Per-context migrations `tableName`: **works.** After `pnpm migration:up --context users` on `.data/pglite`, the database holds `users` and `mikro_orm_migrations_users` (with the initial migration recorded) and no default `mikro_orm_migrations` table.
- (b) The CLI **needs a TypeScript loader** to read `src/mikro-orm.config.ts`. Without one it skips the TS config and fails with "config file not found in ['./dist/mikro-orm.config.js', './mikro-orm.config.js']". Node's built-in type stripping is not used by the CLI, and it would not resolve the `.js` relative imports anyway. `tsx` was added as a dev dependency, and the CLI picks it up automatically.
- (c) Primary key names: **no clean per-entity option.** `PrimaryKeyOptions` adds nothing over `PropertyOptions`, and the schema generator builds the PK index with no name, so the name comes from the naming strategy (`<table>_pkey`). The default `users_pkey` is kept, as the spec allows.

**Other findings and decisions:**

- Pinned `@mikro-orm/*` to `7.2.11` (exact), `@mikro-orm/nestjs` to `7.1.0`. `7.2.12` was published inside pnpm's `minimumReleaseAge` window, and pnpm would only install it by writing exclusions into a new `pnpm-workspace.yaml`.
- The migration snapshot name defaults to `.snapshot-<last segment of dbName>`, so it would differ between `memory://` and `.data/pglite`. Each module config sets `snapshotName: ".snapshot-<module>"`.
- `migration:create` is `PGLITE_DATA_DIR=memory:// mikro-orm migration:create`. Usage: `pnpm migration:create --context users -n users_<label>` and `pnpm migration:up --context users`.
- The app uses `appOrmConfig()` (every module's entities, no `contextName`, no Migrator) via `forRootAsync({ driver: PgliteDriver, useFactory })`, so the env is read at boot. A `contextName` on the app config would move the Nest providers to a named context.
- The partial unique `uq_users_email` is generated as `create unique index ... where "deleted_at" is null` (a partial index, not a table constraint), which is how Postgres expresses partial uniqueness.
- E2E harness: `createTestApp()` in `test/support/test-app.ts`. It boots `AppModule` on `memory://` (set by `vitest.config.e2e.ts` `env`), runs each module's real migrations on the app's PGlite instance through `driverOptions.pglite`, and returns `{ app, em, close }`.
- Drift test: `test/modules/users/migrations.e2e-spec.ts`. Checked that it fails when the schema changes (renaming the unique index produced a non-empty diff).
