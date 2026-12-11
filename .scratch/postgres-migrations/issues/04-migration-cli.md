# 04: `migration:generate` and `migration:create` take `--path`

**What to build:** A wrapper script replaces the raw MikroORM CLI for generating and creating migrations. `--path` only chooses the folder the file is written to. The diff is always every entity against the live database.

**Blocked by:** 01

**Status:** resolved

- [x] `pnpm migration:generate --path <dir> -n <module>_<label>` writes a migration for the current diff into `<dir>` and writes no file when there is no diff.
- [x] `pnpm migration:create --path <dir> -n <module>_<label>` writes a file with empty `up` and `down`. The `diff.up.length === 0` early return in `Migrator.create` must not skip it. Verify this on a real run.
- [x] The pure validation function rejects a path that does not match `^src/modules/[a-z0-9-]+/persistence/migrations$` after normalisation, a missing `-n`, and a name that does not start with `<module>_`. Each rejection prints the expected form and exits 1.
- [x] `generate` is refused while `hasPendingMigrations()` is true. The message tells the developer to run `migration:up` first.
- [x] A unit test under `test/**/*.spec.ts` covers the validation function. It is the first unit test in the repo.
- [x] `migration:up` and `migration:down` stay on the MikroORM CLI with the same config. `package.json` scripts are updated and the old `PGLITE_DATA_DIR=memory://` prefix is gone.
- [x] The workflow `migration:up`, change one module's schema, `migration:generate --path <that module>` produces a migration that contains no `DROP TABLE` for another module. Check it once by hand and record the result in the ticket's comments.
- [x] `pnpm test`, `pnpm tsc --noEmit`, `pnpm lint` and `pnpm format:check` pass.

## Comments

- No-DROP-TABLE workflow, checked by hand on Postgres 17: `migration:up`, then a temporary second module (`tmpmod`, table `tmps`) generated and applied, then a nullable `phone` column added to the users schema, then `migration:generate --path src/modules/users/persistence/migrations -n users_add_phone`. The file holds only `alter table "users" add "phone"` and its `drop column` in `down`; no `DROP TABLE`. The temporary module and migrations were removed afterwards.
- Blank create: `migration:create --path <users folder> -n users_blank` wrote a file, so the `diff.up.length === 0` early return does not skip it (blank mode makes the diff `select 1`). The file's `up` and `down` each hold `this.addSql(\`select 1\`)`, MikroORM's own blank template, not truly empty bodies.
- Pending guard: with an unapplied migration present, `migration:generate` printed the `migration:up` message and exited 1. With no diff it wrote no file.
- `hasPendingMigrations()` does not exist in `@mikro-orm/migrations` 7.2.11, so the guard uses `(await migrator.getPending()).length > 0`.
- Layout: the pure validation lives in `scripts/migration-arguments.ts` (`parseMigrationArguments`), tested in `test/scripts/migration-arguments.spec.ts`; the CLI wrapper is `scripts/migration.ts`. AGENTS.md command and migrations lines were updated for the new scripts.
