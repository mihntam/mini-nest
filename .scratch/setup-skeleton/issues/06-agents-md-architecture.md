# 06: AGENTS.md describes the skeleton

**What to build:** An AI agent reading AGENTS.md knows where new code goes and which rules it must follow. Rewrite the architecture section to cover:
- the module layout (contracts, domain, persistence, features/<use-case>);
- the boundaries and what lint enforces;
- import style (`#modules` alias with no extension across modules, relative `.js` imports within a module);
- the constraint naming convention (`uq_` / `idx_` / `fk_` / `ck_` + `<table>_<cols>`);
- the manual per-module migration workflow and its scripts;
- the test layout and the e2e harness.

See spec § Tooling (AGENTS.md) and user stories 30–31.

**Blocked by:** 03, 04, 05

**Status:** resolved

- [x] The architecture section no longer describes the hello-world starter.
- [x] Layout, boundaries, import style, naming convention, migration workflow and test layout are each covered. Keep it short and pointer-style, and reference ADR 0001/0002 and `GLOSSARY.md` rather than restating them.
- [x] The commands section matches the real package scripts, including the migration scripts.
- [x] Every command it documents runs successfully.

## Comments

Verified every documented command: `pnpm build`, `pnpm start:prod` and `pnpm start:dev` (`GET /users` returns 200 after `migration:up`), `pnpm tsc --noEmit`, `pnpm lint`, `pnpm format`, `pnpm test` (no unit files, exits 0), `pnpm test:e2e` (22 pass), a single e2e test with `-t`, `pnpm migration:create --context users` ("No changes required"), and `pnpm migration:up --context users` on a fresh data dir.

- The old AGENTS.md gave the unit glob as `src/**/*.spec.ts`. `vitest.config.ts` uses `test/**/*.spec.ts`, so AGENTS.md now says that.
- `pnpm format` reformats `src/main.ts`, which was never Prettier-formatted. I left that change out because it is out of scope.
