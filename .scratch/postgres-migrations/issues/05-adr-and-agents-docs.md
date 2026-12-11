# 05: ADR 0004 and AGENTS.md describe the new migration setup

**What to build:** Record the decision and bring the agent docs in line with the code from tickets 01 to 04.

**Blocked by:** 03, 04

**Status:** resolved

- [x] `docs/adr/0004-*.md` states: one config, one history table, no snapshot, migration folder per module through the CLI `--path`, full-entity diff, boot migration with advisory lock and `MIGRATIONS_RUN`, Testcontainers with a template database. It lists tier 3 named data sets as a documented extension with its trigger (slow or shared seed), not built.
- [x] ADR 0002 is marked superseded by 0004. The first spec's text about per-module contexts is not edited.
- [x] `AGENTS.md` commands, architecture, **New module**, **Migrations** and **Tests** text match the code: no `--context`, no `PGLITE_DATA_DIR`, no snapshots, the new scripts, the boot behaviour, and the Testcontainers setup. It keeps the pointer style and the no-comments rule.
- [x] `GLOSSARY.md` and `README.md` have no stale PGlite or per-module-context mentions.
- [x] Every command that AGENTS.md documents still runs successfully.

## Comments

- ADR 0004 is `docs/adr/0004-postgres-single-config-migrations-at-boot.md`. ADR 0002 got a Status line pointing at it; its body is unchanged.
- GLOSSARY.md and README.md had no PGlite or per-module-context text, so they are unchanged.
- Commands run against a throwaway Postgres 17 on port 54329: tsc, lint, format:check, test, test:e2e (30 passed), single test, build, start:prod, start:dev (needs a `.env` with `DATABASE_URL`; none is committed), migration:up, :down, :generate (no diff, no file) and :create.
