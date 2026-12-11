# Per-module migrations through MikroORM CLI contexts

Status: superseded by [ADR 0004](0004-postgres-single-config-migrations-at-boot.md).

Each module owns its migrations in `src/modules/<context>/persistence/migrations/`. The root `mikro-orm.config.ts` exports one MikroORM config per module. Each config has its own `contextName`, only that module's entities (plus the shared base schema), its own migrations `path` and its own migrations `tableName` (`mikro_orm_migrations_<context>`). Migrations are created and applied by hand, one module at a time: `mikro-orm migration:create --context <context>` and `migration:up --context <context>`. The app never changes the schema at boot.

MikroORM's default is a single migrations folder and table, diffed against every entity at once. That would let one migration mix changes from several modules and blur which module owns which tables. A context per module keeps each diff scoped to one module. A separate history table per module removes any ordering or name collision between modules. This works because modules share no tables and no foreign keys.

## Considered Options

- **One global `src/migrations/`.** This is MikroORM's default and the simplest, but ownership is lost.
- **Per-module folders, one shared table, gathered by a glob.** Rejected: it needs a custom `Migrator` subclass to fix the cross-folder run order and to detect duplicate names.
- **One Postgres schema per module.** Rejected for now as too heavy. Revisit if modules need real isolation in the database.

## Consequences

- Adding a module means adding one entry to `mikro-orm.config.ts`.
- Generate migrations against an in-memory database. On a module's first run there is no snapshot yet, so the diff is taken against the live database, and on a shared database that diff could drop other modules' tables.
- Constraint names (`uq_`, `idx_`, `fk_`, `ck_` + `<table>_<cols>`) are written by hand in each schema. This is a coding convention, not generated code.
