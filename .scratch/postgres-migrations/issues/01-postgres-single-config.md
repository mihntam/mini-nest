# 01: App runs on PostgreSQL with one MikroORM config

**What to build:** Replace PGlite with PostgreSQL for the running app and the CLI. One MikroORM config reads `DATABASE_URL`, loads entities, and uses one migrations table. Add a `docker-compose.yml` so `pnpm start:dev` works after `docker compose up`. Migrations stay manual in this ticket and tests are not touched yet.

**Blocked by:** none

**Status:** resolved

- [x] `@mikro-orm/postgresql` and `pg` are installed. The app config uses the Postgres driver and `DATABASE_URL`. `PGLITE_DATA_DIR` is gone from source and docs.
- [x] `moduleConfig()`, `moduleOrmConfigs`, `usersOrmConfig` and `--context` are removed. One `ormConfig()` serves the app and the CLI. It sets `snapshot: false`, `emit: "ts"`, `tableName: "migrations"`, `path: "dist/modules"`, `pathTs: "src/modules"` and `glob: "*/persistence/migrations/!(*.d).{js,ts}"`. There is no `isTs` branch: MikroORM chooses `path` or `pathTs`.
- [x] The app loads entities with `autoLoadEntities`. The CLI loads them with a glob over `src/modules/**/persistence/*.schema.ts`. The `usersEntities` list is removed if nothing else uses it.
- [x] `.snapshot-users.json` and `.data/pglite` are deleted. `Migration20261126135233_users_initial.ts` is unchanged.
- [x] `docker-compose.yml` runs `postgres:17-alpine` with a named volume on port 5432, matching `DATABASE_URL` in `.env`. The image tag is one constant shared with ticket 02.
- [x] `pnpm migration:up` applies `users_initial` to a fresh compose database, and `pnpm start:dev` then serves `POST` and `GET` `/users`. The same glob also finds the migration when run against `dist` after `pnpm build`; check both once and record the result in the ticket's comments.
- [x] `pnpm tsc --noEmit`, `pnpm lint`, `pnpm build` and `pnpm format:check` pass. E2E tests may be red until ticket 02 and must not be skipped to hide that.

## Comments

- migration:up check on a fresh Postgres 17 database, both found `Migration20261126135233_users_initial` through the one glob and applied it: against `src` (`pnpm migration:up`, TS via the CLI) and against `dist` after `pnpm build` (JS, `MikroORM.init` with the built `dist/mikro-orm.config.js`). `node dist/main` then served `POST` and `GET` `/users`.
- Entities: `UsersModule` now registers `UserSchema` in `forFeature` (the `User` class has no decorator, so `autoLoadEntities` needs the schema). `@InjectRepository(User)` still resolves.
- CLI scripts run through `node --env-file-if-exists=.env` so `DATABASE_URL` comes from `.env`.
- Tests: `test/support/test-app.ts` and the drift test were adjusted only to compile and run `migrator.up()` against `DATABASE_URL`. E2E is red/flaky until ticket 02 (files share one database).
