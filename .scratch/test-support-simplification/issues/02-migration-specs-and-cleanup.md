# 02: Migration specs on the new setup, old support files removed

**What to build:** the two migration specs run without the template database, and the old support code is deleted.

**Blocked by:** 01

**Status:** resolved

- [x] `users/migrations.e2e-spec.ts` imports `test.setup.js` and asserts `orm.schema.getUpdateSchemaSQL()` is empty against the migrated database.
- [x] `app/migrations-on-boot.e2e-spec.ts` does not import `test.setup`. It creates and drops its own empty databases with a `pg` `Client` inside the spec, builds its own testing module (the duplicate is accepted, it tests app infrastructure) with only a `query` and a `boot` helper, and keeps all existing cases (create, second boot, `MIGRATIONS_RUN=false`, two apps at once, failing migration, unreachable database).
- [x] `test/scripts/migration-arguments.spec.ts` uses `toBeTruthy()` / `toBeFalsy()` instead of `toBe(true)` / `toBe(false)`.
- [x] The whole `test/support/` folder and `test/infra/docker-compose.e2e-spec.ts` are deleted. `test/` holds `global.setup.ts` and `test.setup.ts`.
- [x] `process.env` is assigned only in `global.setup.ts` and, where a spec needs it, for `MIGRATIONS_RUN` / `DATABASE_URL` inside the migrations-on-boot spec.
- [x] `pnpm test:e2e`, `pnpm tsc --noEmit`, `pnpm lint` and `pnpm format:check` pass.

## Comments

### Implementation results (ticket 02)

- Done together with ticket 01 in one commit (6d7aa9b), because 01 alone cannot pass the pre-commit hook (tsc errors from inject("databaseUrl")).
- Drift spec uses app.get(MikroORM).schema.getUpdateSchemaSQL() via test.setup; migrations-on-boot spec uses its own pg Client and its own testing module (revised: no bootApp helper), restores DATABASE_URL and clears MIGRATIONS_RUN in afterAll.
- Deleted database.ts, test-app.ts, test-app.e2e-spec.ts; later revised by the author: test/support/ and docker-compose.e2e-spec.ts removed, setup files live in test/.
- pnpm test:e2e: 5 files, 30 tests pass. tsc, lint, format:check pass (line-length warnings only). The pre-commit hook (pnpm check) passed on commit.
