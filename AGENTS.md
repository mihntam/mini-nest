# AGENTS.md
This file provides guidance to agents when working with code in this repository.


## Commands

Package manager is pnpm. Scripts are in `package.json`; the gotchas:

- `pnpm check` (tsc, lint, format:check, unit tests) runs in the Husky pre-commit hook; e2e is not in it because it needs Docker.
- `pnpm start:dev` needs `.env` (`cp .env.example .env`) and Postgres (`docker compose up -d`). A stopped or unreachable Postgres fails the boot after 5 s.
- `pnpm test:e2e` starts its own Postgres through Testcontainers and needs a Docker daemon.
- Single test: `pnpm vitest run test/path/to/file.e2e-spec.ts -t "test name" --config ./vitest.config.e2e.ts`
- `pnpm format:check` exits 1 only when a file would be reformatted; lines over `max_line_length` only warn.
- `pnpm migration:generate --path src/modules/<module>/persistence/migrations -n <module>_<label>` (and `migration:create`): see Migrations below.

## Architecture

NestJS 12 modular monolith on the Node platform adapter, MikroORM 7 on PostgreSQL. Read ADR 0001 (layout, boundaries), ADR 0004 (Postgres, migrations; supersedes ADR 0002), ADR 0003 (CQRS, Swagger) and `GLOSSARY.md` (domain words for names) before adding code.

```
src/
  main.ts                bootstrap; serves Swagger at /swagger (JSON /swagger-json), built at runtime
  app.module.ts          imports contexts + shared infra (MikroORM, CqrsModule) only; no business providers
  mikro-orm.config.ts    one ormConfig() for the app and the CLI
  shared/kernel/         framework-free base entity
  shared/persistence/    BaseEntitySchema (softDelete filter)
  shared/application/    Paginated<T>, paginationQueryParamsSchema (swagger-free)
  shared/decorators/     @ApiPaginatedResponse(ItemClass)
  modules/<module>/
    <module>.module.ts   composition root of the context
    contracts/           the only surface other modules may import
    domain/              framework-free entities
    persistence/         EntitySchemas (`*.schema.ts`), migrations/
    features/<use-case>/ one slice: <use-case>.command.ts or .query.ts, .response.ts, .handler.ts, .controller.ts
```

- **Boundaries** are enforced by `pnpm lint` (`.oxlintrc.json`, ADR 0001). Gaps a regex cannot see, so review by hand: relative cross-module imports from the module root (`../<other>/...`), `contracts/` and `persistence/` (`../../<other>/...`).
- **New module**: copy the three `src/modules/users/...` override blocks in `.oxlintrc.json` (self-import check), keep the cross-module pattern last in each list. Register the module's schemas with `MikroOrmModule.forFeature` (the app auto-loads them; the CLI globs `src/modules/**/persistence/*.schema.ts`). Migrations in `persistence/migrations/` are found by glob; `mikro-orm.config.ts` needs no change.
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
- **Design**: in `src/`, follow OOP and SOLID: one responsibility per class, depend on abstractions at module seams, small focused interfaces, extend through new classes rather than editing stable ones.
- **No comments**: write no comments in source or test code that explain what code does or why. Make the code readable through names, small functions and types instead. Config files (`.oxlintrc.json`, `vitest.config*.ts`, `mikro-orm.config.ts`) may keep explanatory comments.
- **Constraint names**, written by hand in each schema: `uq_` / `idx_` / `fk_` / `ck_` + `<table>_<cols>` (e.g. `uq_users_email`). PKs keep the default `<table>_pkey`.
- **Migrations** (ADR 0004): change one module's schema per migration, because the diff is every entity against the live database. Workflow: `migration:up`, change the schema, `migration:generate --path <that module's folder> -n <module>_<label>`, commit the file, `migration:up`. The app also applies pending migrations at boot (`MIGRATIONS_RUN=false` skips it). A dev database created before ADR 0004 has its history in `mikro_orm_migrations`; rename it to `migrations` once (`alter table mikro_orm_migrations rename to migrations`) or the app re-runs `users_initial` and fails.
- **Tests** (ADR 0004 describes the setup): e2e only, under `test/modules/<module>/`, with supertest against the real `AppModule`. `pnpm test:e2e` needs Docker; files run serially on one database that is cleared before each test, so seed per test in `beforeEach`. A spec that does not import `test/test.setup.ts` gets no app (`migrations-on-boot.e2e-spec.ts` relies on this). Each module keeps a migrations drift test (`migrations.e2e-spec.ts`). Vitest `globals: true`.
- **Review**: `CODING_STANDARDS.md` holds the judgement rules a reviewer applies to a diff.

## Agent skills

### Issue tracker

Issues are tracked as local markdown files under `.scratch/<feature>/`. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default triage labels are used as-is: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human` and `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context layout: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

## Research answers

When answering a research or investigation question, keep prose short. Prefer diagrams (Mermaid or ASCII) and pseudocode over paragraphs to explain flows, structure, and findings.
