# 03: Docs describe the new test setup

**What to build:** repo docs match the code after tickets 01 and 02.

**Blocked by:** 02

**Status:** resolved

- [x] `AGENTS.md` commands: remove the `TEST_POSTGRES_URL` reuse line and the "scratch database on the compose Postgres" wording that depends on it; say `pnpm test:e2e` needs a Docker daemon.
- [x] `AGENTS.md` Tests section: describe `test.setup.ts` (`app`, `request`), serial files on one database, tables cleared before each test, and the migrations-on-boot exception.
- [x] `CODING_STANDARDS.md` Tests section: replace the `createTestApp` / `bootApp in test-app.ts` / `TestDatabase` / `TEMPLATE_DATABASE` rules with ones that match the new files.
- [x] `CODING_STANDARDS.md` Tests section adds the assertion style rule from the spec.
- [x] ADR 0004 wording about the template database and per-test databases is updated or marked superseded for the test setup.
- [x] `pnpm format:check` passes.

## Comments
