# 05: Lint enforces module and slice boundaries

**What to build:** `pnpm lint` fails when code crosses an architectural boundary:
- a module importing another module's internals (anything other than its contracts or module file);
- a slice importing a sibling slice;
- domain or shared kernel code importing Nest or MikroORM;
- a module importing itself through the `#modules` alias;
- any import cycle.

Tests are exempt. See spec § Tooling (oxlint `no-restricted-imports`) and user stories 14–18.

**Blocked by:** 02

**Status:** ready-for-agent

- [ ] Base rule: `#modules/*` is allowed only into `contracts/` or `*.module`.
- [ ] Features override: adds the sibling-slice pattern and repeats the cross-module pattern, because overrides replace the base options.
- [ ] Domain/kernel override: bans `@nestjs/*` and `@mikro-orm/*` and repeats the cross-module pattern.
- [ ] Importing your own module through the alias is flagged.
- [ ] `import/no-cycle` is on.
- [ ] A `test/**` override turns the boundary rules off.
- [ ] Each rule is shown to fire with a throwaway violating import, which is then removed. Record the evidence in a `## Comments` section on this ticket.
- [ ] `pnpm lint` is clean on the real code.
