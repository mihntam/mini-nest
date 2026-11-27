# AGENTS.md
This file provides guidance to agents when working with code in this repository.


## Commands

Package manager is pnpm.

- `pnpm start:dev` — run with watch (`PORT` env, default 3000; `PGLITE_DATA_DIR` env, default `.data/pglite`)
- `pnpm build` — `nest build` via `tsconfig.build.json` (rootDir `src`, outputs `dist/`); `pnpm start:prod` runs `dist/main`
- `pnpm tsc --noEmit` — type-check `src/` and `test/` under the strict profile
- `pnpm lint` — oxlint with type-aware rules; enforces the boundaries below; `no-floating-promises` is an error
- `pnpm format` — Prettier: 4-space indent, double quotes, trailing commas, width 120
- `pnpm test` — unit tests, `test/**/*.spec.ts` (none yet)
- `pnpm test:e2e` — e2e tests, `test/**/*.e2e-spec.ts` (`vitest.config.e2e.ts`)
- Single test: `pnpm vitest run test/path/to/file.e2e-spec.ts -t "test name" --config ./vitest.config.e2e.ts`
- `pnpm migration:create --context <module> -n <module>_<label>` — diff one module's schemas into a new migration (runs on `memory://`)
- `pnpm migration:up --context <module>` — apply one module's migrations to `PGLITE_DATA_DIR`

## Architecture

NestJS 12 modular monolith on the Node platform adapter, MikroORM 7 on PGlite. Read ADR 0001 (layout, boundaries), ADR 0002 (migrations) and `GLOSSARY.md` (domain words for names) before adding code.

```
src/
  app.module.ts          imports contexts + shared infra only; no business providers
  mikro-orm.config.ts    one config per module (moduleOrmConfigs) + appOrmConfig()
  shared/kernel/         framework-free base entity
  shared/persistence/    BaseEntitySchema (softDelete filter)
  modules/<module>/
    <module>.module.ts   composition root of the context
    contracts/           the only surface other modules may import
    domain/              framework-free entities
    persistence/         EntitySchemas, index.ts (entity list), migrations/
    features/<use-case>/ one slice: controller, request/query, handler, response
```

- **Boundaries** (`pnpm lint`, `src/` only): another module only via `contracts/` or `*.module`; no slice imports a sibling slice; `domain/` and `shared/kernel/` import no `@nestjs/*` or `@mikro-orm/*`; no import cycles; no self-import through the alias. `test/**` is exempt. Relative cross-module imports are caught in slices, `domain/` and `shared/kernel/`, and anywhere via `../modules/`; **not** caught from the module root (`../<other>/...`), `contracts/` or `persistence/` (`../../<other>/...`), because a regex cannot see the importing file's depth. Review those by hand.
- **New module**: copy the three `src/modules/users/...` override blocks in `.oxlintrc.json` (self-import check), keep the cross-module pattern last in each list, and add a `moduleConfig()` entry to `moduleOrmConfigs` in `mikro-orm.config.ts` (`appOrmConfig()` takes every module's entities from that list).
- **Imports**: across modules, `#modules/<module>/...` with no extension; within a module, relative with `.js`. ESM throughout (`module: nodenext`).
- **Slices** inject `EntityManager` and call `flush()` once. Validate with Zod via `@Body({ schema })` / `@Query({ schema })` (global `StandardSchemaValidationPipe`). Name the Zod value `<useCase><Kind>Schema` and its `z.output` type `<UseCase><Kind>` (e.g. `provisionUserRequestSchema` / `ProvisionUserRequest`, `listUsersQuerySchema` / `ListUsersQuery`).
- **`interface` vs `type`**: `interface` only for DI contracts or shapes a class `implements`. DTOs, response shapes and other data shapes use `type` (e.g. `export type ListUsersResponse = { ... }`).
- **Design**: follow OOP and SOLID: one responsibility per class, depend on abstractions at module seams, small focused interfaces, extend through new classes rather than editing stable ones.
- **No comments**: write no comments in source or test code that explain what code does or why. Make the code readable through names, small functions and types instead. Config files (`.oxlintrc.json`, `vitest.config*.ts`, `mikro-orm.config.ts`) may keep explanatory comments.
- **Constraint names**, written by hand in each schema: `uq_` / `idx_` / `fk_` / `ck_` + `<table>_<cols>` (e.g. `uq_users_email`). PKs keep the default `<table>_pkey`.
- **Migrations**: manual, per module, never at boot. Change a schema, run `migration:create`, commit the migration and `.snapshot-<module>.json`, then `migration:up`. The CLI loads the TS config through `tsx`.
- **Tests**: e2e only, under `test/modules/<module>/`. `createTestApp()` (`test/support/test-app.ts`) boots the real `AppModule` on a fresh `memory://` PGlite with every module's real migrations; drive it with supertest and assert HTTP behaviour. Each module keeps a migrations drift test (`migrations.e2e-spec.ts`). Vitest `globals: true`.

## Agent skills

### Issue tracker

Issues are tracked as local markdown files under `.scratch/<feature>/`. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default triage labels are used as-is: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human` and `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context layout: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

## Research answers

When answering a research or investigation question, keep prose short. Prefer diagrams (Mermaid or ASCII) and pseudocode over paragraphs to explain flows, structure, and findings.
