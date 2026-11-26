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

**Status:** ready-for-agent

- [ ] The architecture section no longer describes the hello-world starter.
- [ ] Layout, boundaries, import style, naming convention, migration workflow and test layout are each covered. Keep it short and pointer-style, and reference ADR 0001/0002 and `GLOSSARY.md` rather than restating them.
- [ ] The commands section matches the real package scripts, including the migration scripts.
- [ ] Every command it documents runs successfully.
