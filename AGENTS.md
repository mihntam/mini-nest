# AGENTS.md
This file provides guidance to agents when working with code in this repository.


## Commands

Package manager is pnpm.

- `pnpm start:dev` — run with watch (`PORT` env, default 3000; `PGLITE_DATA_DIR` env, default `.data/pglite`)
- `pnpm build` — `nest build` via `tsconfig.build.json` (rootDir `src`, outputs `dist/`); `pnpm start:prod` runs `dist/main`
- `pnpm tsc --noEmit` — type-check `src/` and `test/` under the strict profile
- `pnpm lint` — oxlint with type-aware rules; enforces the boundaries below; `no-floating-promises` is an error
- `pnpm format` — TypeScript's own formatter (`scripts/format.ts`) on `src/`, `test/`, `scripts/` and root `*.ts`, skipping `**/migrations/**`; indent, line endings, final newline and trailing whitespace come from `.editorconfig`, semicolons are inserted. It does not wrap lines or enforce quotes or trailing commas
- `pnpm format:check` — gate: exits 1 when a file would be reformatted; lines over `max_line_length` only warn
- `pnpm test` — unit tests, `test/**/*.spec.ts` (none yet)
- `pnpm test:e2e` — e2e tests, `test/**/*.e2e-spec.ts` (`vitest.config.e2e.ts`)
- Single test: `pnpm vitest run test/path/to/file.e2e-spec.ts -t "test name" --config ./vitest.config.e2e.ts`
- `pnpm migration:create --context <module> -n <module>_<label>` — diff one module's schemas into a new migration (runs on `memory://`)
- `pnpm migration:up --context <module>` — apply one module's migrations to `PGLITE_DATA_DIR`

## Architecture

NestJS 12 modular monolith on the Node platform adapter, MikroORM 7 on PGlite. Read ADR 0001 (layout, boundaries), ADR 0002 (migrations), ADR 0003 (CQRS, Swagger) and `GLOSSARY.md` (domain words for names) before adding code.

```
src/
  main.ts                bootstrap; serves Swagger at /swagger (JSON /swagger-json), built at runtime
  app.module.ts          imports contexts + shared infra (MikroORM, CqrsModule) only; no business providers
  mikro-orm.config.ts    one config per module (moduleOrmConfigs) + appOrmConfig()
  shared/kernel/         framework-free base entity
  shared/persistence/    BaseEntitySchema (softDelete filter)
  shared/application/    Paginated<T>, paginationQueryParamsSchema (swagger-free)
  shared/decorators/     @ApiPaginatedResponse(ItemClass)
  modules/<module>/
    <module>.module.ts   composition root of the context
    contracts/           the only surface other modules may import
    domain/              framework-free entities
    persistence/         EntitySchemas, index.ts (entity list), migrations/
    features/<use-case>/ one slice: <use-case>.command.ts or .query.ts, .response.ts, .handler.ts, .controller.ts
```

- **Boundaries** (`pnpm lint`, `src/` only): another module only via `contracts/` or `*.module`; no slice imports a sibling slice; `domain/` and `shared/kernel/` import no `@nestjs/*` or `@mikro-orm/*`; no import cycles; no self-import through the alias. `test/**` is exempt. Relative cross-module imports are caught in slices, `domain/` and `shared/kernel/`, and anywhere via `../modules/`; **not** caught from the module root (`../<other>/...`), `contracts/` or `persistence/` (`../../<other>/...`), because a regex cannot see the importing file's depth. Review those by hand.
- **New module**: copy the three `src/modules/users/...` override blocks in `.oxlintrc.json` (self-import check), keep the cross-module pattern last in each list, and add a `moduleConfig()` entry to `moduleOrmConfigs` in `mikro-orm.config.ts` (`appOrmConfig()` takes every module's entities from that list).
- **Imports**: across modules, `#modules/<module>/...`; `src/shared/...` through `#shared/...`; within a module, relative with `.js`. Aliased files end in `.js` (`#modules/users/users.module.js`, `#shared/application/paginated.js`); a folder with an `index.ts` is imported bare (`#shared/application`). ESM throughout (`module: nodenext`).
- **Slices** (CQRS, ADR 0003): the controller injects `CommandBus` / `QueryBus` and returns `bus.execute(new XCommand(...))`; it holds no logic. The handler is a `@CommandHandler(X)` / `@QueryHandler(X)` implementing `ICommandHandler<X>` / `IQueryHandler<X>`, and is listed in the module's `providers`. It injects `EntityManager`, MikroORM's generic `EntityRepository<T>` (`@InjectRepository(T)`, with `MikroOrmModule.forFeature({ entities: [T] })` in the module's `imports`), or both. Commands flush through `EntityManager`, since a repository has no `flush`. There is no hand-written repository class per aggregate.
  - **Commands** extend `Command<Response>` and wrap the validated body as `readonly payload`. The handler calls `flush()` once and returns only the created id (e.g. `ProvisionUserResponse { id }`); callers read state back through a query.
  - **Queries** extend `Query<Response>` and wrap validated URL params as `readonly queryParams`. The handler only reads: no `persist`, no `flush`. List queries `.extend()` `paginationQueryParamsSchema` and return `new Paginated(total, items)`.
  - **Path params** get their own constructor field beside `payload` / `queryParams`, validated with `@Param({ schema })`.
  - **Validation**: Zod via `@Body({ schema })` / `@Query({ schema })` / `@Param({ schema })` (global `StandardSchemaValidationPipe`). Name schemas `<useCase>PayloadSchema` / `<useCase>QueryParamsSchema` and their `z.output` types `<UseCase>Payload` / `<UseCase>QueryParams` (e.g. `provisionUserPayloadSchema` / `ProvisionUserPayload`).
- **Responses** are classes, because Swagger needs runtime metadata: `@ApiProperty() readonly x!: T` fields and `constructor(props: Self) { Object.assign(this, props); }`. Build them from an explicit object literal of the exposed fields (`new UserItem({ id, email, displayName, createdAt })`); pass the entity's fields, never the entity itself.
- **Swagger** documents inputs from the same Zod schemas that validate them, and responses from the response classes: `@ApiCreatedResponse({ type: X })`, or `@ApiPaginatedResponse(ItemClass)` for a `Paginated<ItemClass>`. Error responses are not documented yet.
- **DI ports**: an `interface` for the type plus a `Symbol` token, injected with `@Inject(TOKEN)`. No port exists yet.
- **`interface` vs `type`**: `interface` only for DI ports or shapes a class `implements`. Response shapes are classes (above); other data shapes use `type` (e.g. `export type PaginationQueryParams = z.output<...>`).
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
