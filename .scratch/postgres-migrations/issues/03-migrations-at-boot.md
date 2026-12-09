# 03: App applies pending migrations at boot

**What to build:** `AppModule` runs `migrator.up()` in `OnApplicationBootstrap`, under a Postgres advisory lock, unless `MIGRATIONS_RUN=false`. A failed migration stops the app before it listens.

**Blocked by:** 01, 02

**Status:** ready-for-agent

- [ ] `AppModule` implements `OnApplicationBootstrap`. With `MIGRATIONS_RUN` unset or any value other than `false`, it takes `pg_advisory_lock` on a dedicated connection, calls `migrator.up()`, and releases the lock in `finally`.
- [ ] A migration error propagates, bootstrap fails, the process exits non-zero and nothing listens.
- [ ] `createTestApp()` sets `MIGRATIONS_RUN=false`, because the template already holds the schema.
- [ ] `test/modules/app/migrations-on-boot.e2e-spec.ts` covers four cases on a database created without a template: boot with `MIGRATIONS_RUN=true` creates the users table and a history row for `users_initial`; a second boot on the same database succeeds and adds no row; boot with `MIGRATIONS_RUN=false` creates no tables; two apps booting at once leave exactly one history row per migration.
- [ ] A migration that throws is covered by a test that expects the boot to reject.
- [ ] `pnpm test:e2e`, `pnpm tsc --noEmit`, `pnpm lint` and `pnpm format:check` pass.
