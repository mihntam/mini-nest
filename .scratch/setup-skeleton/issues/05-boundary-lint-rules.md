# 05: Lint enforces module and slice boundaries

**What to build:** `pnpm lint` fails when code crosses an architectural boundary:
- a module importing another module's internals (anything other than its contracts or module file);
- a slice importing a sibling slice;
- domain or shared kernel code importing Nest or MikroORM;
- a module importing itself through the `#modules` alias;
- any import cycle.

Tests are exempt. See spec § Tooling (oxlint `no-restricted-imports`) and user stories 14–18.

**Blocked by:** 02

**Status:** resolved

- [x] Base rule: `#modules/*` is allowed only into `contracts/` or `*.module`.
- [x] Features override: adds the sibling-slice pattern and repeats the cross-module pattern, because overrides replace the base options.
- [x] Domain/kernel override: bans `@nestjs/*` and `@mikro-orm/*` and repeats the cross-module pattern.
- [x] Importing your own module through the alias is flagged.
- [x] `import/no-cycle` is on.
- [x] A `test/**` override turns the boundary rules off.
- [x] Each rule is shown to fire with a throwaway violating import, which is then removed. Record the evidence in a `## Comments` section on this ticket.
- [x] `pnpm lint` is clean on the real code.

## Comments

Done in 8b94944 (`.oxlintrc.json` only). oxlint 1.95.0.

**Red.** Before the change, 14 throwaway probes gave 0 problems. **Green.** After it, `oxlint --type-aware src/ test/` reported exactly these 14:

| Rule | Probe file | Import | Fires |
|---|---|---|---|
| cross-module (base) | `src/probe-cross.ts` | `#modules/users/domain/user`, `#modules/users/persistence/index` | yes, 2 |
| cross-module (base, allowed) | `src/probe-cross.ts` | `#modules/users/contracts/index`, `#modules/users/users.module` | no |
| cross-module (features override) | `src/modules/orders/features/probe-o/cross.ts` | `#modules/users/domain/user` (contracts import allowed) | yes, 1 |
| cross-module (domain override) | `src/modules/orders/domain/cross.ts` | `#modules/users/persistence/index` (contracts import allowed) | yes, 1 |
| sibling slice | `src/modules/users/features/probe-a/sibling.ts` | `../probe-b/handler.js` (`../../domain/user.js`, `./local.js` allowed) | yes, 1 |
| framework-free domain | `src/modules/users/domain/probe-fw.ts` | `@nestjs/common`, `@mikro-orm/core` (`node:crypto` allowed) | yes, 2 |
| framework-free kernel | `src/shared/kernel/probe-fw.ts` | `@nestjs/core`, `@mikro-orm/postgresql` | yes, 2 |
| self-import | `users/persistence/`, `users/domain/`, `users/features/probe-a/` | `#modules/users/contracts/index`, `#modules/users/users.module` | yes, 3 |
| `import/no-cycle` | `src/probe-cycle-a.ts` and `src/probe-cycle-b.ts` | each imports the other | yes, 2 |
| `test/**` exempt | `test/probe-exempt.ts` and `-b.ts` | deep `#modules` imports plus a cycle | no |

The probes were removed, and `pnpm lint` is clean on the real code.

Things found along the way:
- `typescript/no-restricted-imports` is the same rule as `eslint/no-restricted-imports`. An override setting either one replaces the other, so it can't be used as a second, independent instance.
- The Rust regex engine has no lookahead, so the cross-module allowlist uses a glob group with `!` negations.
- When an import matches a `!` negation, oxlint allows it and checks no later patterns. So the cross-module group must come **last** in every pattern list. Otherwise it lets `#modules/users/contracts/...` through before the self-import pattern sees it.
- A file pattern can't refer to the importing file's own module, so self-import needs per-module overrides (`src/modules/users/**`, `.../features/**`, `.../domain/**`). Copy these three blocks for each new module. The generic `src/modules/*/...` overrides still cover modules that don't have their blocks yet.
