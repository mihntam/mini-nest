# 05: ADR 0004 and AGENTS.md describe the new migration setup

**What to build:** Record the decision and bring the agent docs in line with the code from tickets 01 to 04.

**Blocked by:** 03, 04

**Status:** ready-for-agent

- [ ] `docs/adr/0004-*.md` states: one config, one history table, no snapshot, migration folder per module through the CLI `--path`, full-entity diff, boot migration with advisory lock and `MIGRATIONS_RUN`, Testcontainers with a template database. It lists tier 3 named data sets as a documented extension with its trigger (slow or shared seed), not built.
- [ ] ADR 0002 is marked superseded by 0004. The first spec's text about per-module contexts is not edited.
- [ ] `AGENTS.md` commands, architecture, **New module**, **Migrations** and **Tests** text match the code: no `--context`, no `PGLITE_DATA_DIR`, no snapshots, the new scripts, the boot behaviour, and the Testcontainers setup. It keeps the pointer style and the no-comments rule.
- [ ] `GLOSSARY.md` and `README.md` have no stale PGlite or per-module-context mentions.
- [ ] Every command that AGENTS.md documents still runs successfully.
