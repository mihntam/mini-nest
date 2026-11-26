# 02: Persistence foundation and an empty Users module with its initial migration

**What to build:** A developer can create and apply migrations for the Users context, one module at a time, on embedded PGlite with no database server. The app boots against a persistent local database. A test harness gives each e2e file a fresh in-memory database built from the real migrations, and a drift test fails when the User schema and its migrations disagree. The Users module exists with its fixed layout but has no slices yet. See spec § Shared, § Users context, § Validation, § Persistence and migrations, and § Testing Decisions (Seam 2). Follow ADR 0001 and ADR 0002, and use `GLOSSARY.md` terms (User, Deleted User).

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] The shared kernel has a framework-free abstract base entity: `id` (UUID v7, assigned at construction), `createdAt`, `updatedAt`, and a nullable `deletedAt`.
- [ ] Shared persistence has an abstract base `EntitySchema`, registered in the entity list. Child schemas extend it, inherit its columns (no base table is created) and inherit a `softDelete` filter (on by default, `deletedAt: null`, `name` set). A shared `withDeleted` options constant turns that filter off.
- [ ] The Users module folder has `contracts/` (empty), `domain/` (User: email lower-cased by the domain, plus displayName), `persistence/` (User schema, an entity-list index and `migrations/`) and `features/`. The module file is the composition root, and `AppModule` imports it.
- [ ] The User schema declares a partial unique constraint named `uq_users_email`, live rows only.
- [ ] MikroORM runs on the PGlite driver. The data directory defaults to `.data/pglite` (gitignored; parent folders created as needed) and can be overridden by env (tests use `memory://`).
- [ ] The root MikroORM config exports one config per module: `contextName` users, entities = base + Users entities, migrations path = the module's migrations folder, `tableName` `mikro_orm_migrations_users`, `emit: "ts"`.
- [ ] Package scripts wrap `migration:create --context <module> -n <module>_<label>` (generated against `memory://`) and `migration:up --context <module>`. Migrations never run at boot.
- [ ] The Users initial migration and its snapshot are committed. `migration:create` and `migration:up --context users` both succeed.
- [ ] `StandardSchemaValidationPipe` is bound globally as `APP_PIPE`, so test apps get it too.
- [ ] The e2e harness builds the real `AppModule` on a fresh `memory://` PGlite per test file, runs the real Users migrations, and exposes the `EntityManager` so tests can seed data.
- [ ] Drift test: after the Users migrations run on `memory://`, the schema-update SQL for the users context is empty.
- [ ] `pnpm build`, `pnpm lint`, the type-check and both test commands pass. `node dist/main.js` boots after migrating.
- [ ] Check these unverified points and record each answer in a `## Comments` section on this ticket. **Stop and ask** if one fails: (a) the per-context migrations `tableName` works; (b) whether the CLI needs `tsx` (add it only if so); (c) whether primary key names can be configured cleanly per entity (otherwise keep the default).
