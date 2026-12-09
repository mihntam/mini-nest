# 04: `migration:generate` and `migration:create` take `--path`

**What to build:** A wrapper script replaces the raw MikroORM CLI for generating and creating migrations. `--path` only chooses the folder the file is written to. The diff is always every entity against the live database.

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] `pnpm migration:generate --path <dir> -n <module>_<label>` writes a migration for the current diff into `<dir>` and writes no file when there is no diff.
- [ ] `pnpm migration:create --path <dir> -n <module>_<label>` writes a file with empty `up` and `down`. The `diff.up.length === 0` early return in `Migrator.create` must not skip it. Verify this on a real run.
- [ ] The pure validation function rejects a path that does not match `^src/modules/[a-z0-9-]+/persistence/migrations$` after normalisation, a missing `-n`, and a name that does not start with `<module>_`. Each rejection prints the expected form and exits 1.
- [ ] `generate` is refused while `hasPendingMigrations()` is true. The message tells the developer to run `migration:up` first.
- [ ] A unit test under `test/**/*.spec.ts` covers the validation function. It is the first unit test in the repo.
- [ ] `migration:up` and `migration:down` stay on the MikroORM CLI with the same config. `package.json` scripts are updated and the old `PGLITE_DATA_DIR=memory://` prefix is gone.
- [ ] The workflow `migration:up`, change one module's schema, `migration:generate --path <that module>` produces a migration that contains no `DROP TABLE` for another module. Check it once by hand and record the result in the ticket's comments.
- [ ] `pnpm test`, `pnpm tsc --noEmit`, `pnpm lint` and `pnpm format:check` pass.
