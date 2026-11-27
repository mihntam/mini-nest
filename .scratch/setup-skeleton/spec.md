# Spec: Project skeleton — modular monolith with vertical slices, Users context

Status: ready-for-agent

## Problem Statement

The repo is still the NestJS 12 hello-world starter. The research notes in `docs/research/` settled an architecture: a modular monolith, vertical slices inside each module, and MikroORM. None of it exists in code yet. Until it does, a developer has nowhere to put a new use case, nothing stops one module reaching into another's internals, and there is no persistence or migration workflow to follow. Every new feature would invent its own shape.

## Solution

Replace the starter with a working skeleton that proves the architecture end to end, with one real bounded context: **Users**. An operator can **Provision** a **User** and list Users. **Deleted Users** are hidden from reads, and their email can be provisioned again. Lint rules enforce the module and slice boundaries. Persistence is MikroORM on embedded PGlite, so no database server is needed. Each module owns its own migrations and runs them by hand, one module at a time. Later contexts copy the Users module's shape.

Vocabulary follows `GLOSSARY.md` (User, Provision, Deleted User). Decisions follow ADR 0001 (modular monolith with vertical slices), ADR 0002 (per-module migrations) and ADR 0003 (CQRS with `@nestjs/cqrs`, Swagger).

## User Stories

1. As an operator, I want to provision a User with an email and a display name, so that the person has an account without signing up.
2. As an operator, I want the new User's id in the provision response, so that I can refer to the User afterwards.
3. As an operator, I want the email stored lower-cased, so that `Ann@X.com` and `ann@x.com` count as the same User.
4. As an operator, I want a 409 when I provision an email that a live User already has, so that duplicates never exist.
5. As an operator, I want to provision an email that only a Deleted User had, so that a removed person's address can be reused.
6. As an operator, I want a 400 with field-level messages when the body is malformed (missing email, invalid email, empty display name, unknown shape), so that I can correct the request.
7. As an operator, I want to list Users newest first, so that recent provisions appear at the top.
8. As an operator, I want the list paginated with `limit` (default 20, max 100) and `offset` (default 0), so that large lists stay fast.
9. As an operator, I want the list response to include `total`, so that I can page through results.
10. As an operator, I want a 400 when `limit` or `offset` is invalid (non-numeric, negative, limit over 100), so that bad paging is rejected instead of silently clamped.
11. As an operator, I want Deleted Users left out of the list and the total by default (see story 32), so that I see only live accounts.
12. As a developer, I want each bounded context in its own module folder with a fixed internal layout (contracts, domain, persistence, features), so that I always know where code goes.
13. As a developer, I want each use case in its own slice folder, holding its controller, handler, request schema and response shape, so that one change touches one folder.
14. As a developer, I want lint to fail when a module imports another module's internals instead of its contracts or module file, so that boundaries can't erode.
15. As a developer, I want lint to fail when one slice imports a sibling slice, so that slices stay independent.
16. As a developer, I want lint to fail when domain or shared kernel code imports Nest or MikroORM, so that the domain stays framework-free.
17. As a developer, I want lint to fail on import cycles, so that module dependencies stay a DAG.
18. As a developer, I want tests exempt from the boundary rules, so that they can reach module internals (white-box).
19. As a developer, I want a `#modules/...` import alias that works in type-check, build, watch, tests and lint, so that cross-module imports read cleanly.
20. As a developer, I want a shared base entity providing id (UUID v7), createdAt, updatedAt and deletedAt, so that every entity gets the same identity and audit fields.
21. As a developer, I want ids generated in the domain, so that an entity has its id before it is persisted.
22. As a developer, I want soft-delete filtering applied automatically to every entity, switched off per query with `filters: { softDelete: false }` to include Deleted rows, so that no query leaks deleted data by accident.
23. As a developer, I want request validation declared per slice with a Zod schema and enforced globally, so that handlers only ever receive valid input.
24. As a developer, I want to generate a migration for one module only, so that a migration never mixes changes from several modules.
25. As a developer, I want each module's migration history tracked separately, so that modules never collide on migration order or names.
26. As a developer, I want to apply migrations explicitly per module, so that the app never changes the schema on its own.
27. As a developer, I want a persistent local dev database that needs no server, so that I can start the app with no setup.
28. As a developer, I want a test that fails when the entities and migrations drift apart, so that a forgotten migration is caught.
29. As a developer, I want the strict TypeScript profile from the research, so that whole classes of bugs are compile errors.
30. As a developer, I want constraint names to follow `uq_` / `idx_` / `fk_` / `ck_` + `<table>_<cols>`, so that the schema is predictable. This is a coding convention, not generated code.
31. As an AI agent, I want AGENTS.md to describe the layout, boundaries, import style, naming convention and migration workflow, so that generated code follows them.
32. As an operator, I want `withDeleted=true` on the User list to include Deleted Users in items and total, so that I can audit removed accounts.

## Implementation Decisions

**Architecture** (ADR 0001)
- One Nest module per bounded context under the modules folder. Inside a module: `contracts/` (its only public surface), `domain/` (framework-free), `persistence/` (EntitySchema mappings plus an index that exports the module's entity list, plus `migrations/`), and `features/<use-case>/`.
- The module file is the context's composition root. `AppModule` only imports contexts and shared infrastructure, and holds no business providers.
- Slices inject MikroORM's `EntityManager`, its generic `EntityRepository<T>` (registered with `MikroOrmModule.forFeature`), or both. No hand-written repository per aggregate. A command handler makes its changes and calls `flush()` once through the `EntityManager`; that flush is the transaction.
- The Result pattern and the ProblemDetails filter are **deferred**. For now, expected failures throw Nest's built-in HTTP exceptions (`ConflictException`). A unique-constraint violation raised by `flush()` maps to 409.
- Remove the hello-world `AppController`, `AppService` and their e2e test.

**Shared**
- A `shared/kernel` folder holds framework-free domain building blocks: an abstract base entity with `id` (`crypto.randomUUIDv7()`, assigned at construction), `createdAt`, `updatedAt` and `deletedAt` (nullable).
- A `shared/persistence` folder holds an abstract base `EntitySchema`, which child schemas `extends`. The child's table includes the base columns and no base table is created. The base schema must be registered in the ORM's entity list.
- The base schema defines a filter named `softDelete`, on by default, with condition `deletedAt: null`. The definition must include `name`, which the type requires. Child schemas inherit it (verified in a prototype). A call site that needs Deleted rows switches it off inline with `filters: { softDelete: false }`; there is no shared options constant.

**Users context**
- User: `email` (unique among live Users, lower-cased by the domain) and `displayName`, plus the base fields.
- Unique constraint: named `uq_users_email`, partial, live rows only (`where: { deletedAt: null }`, supported by MikroORM 7.2 `uniques`; verified in a prototype).
- Slice `provision-user`: `POST /users`, body `{ email, displayName }`, returns 201 `{ id }`, 400 on schema failure, 409 on a duplicate live email.
- Slice `list-users`: `GET /users?limit&offset&withDeleted`, returns `{ items: [{ id, email, displayName, createdAt }], total }`, ordered by `createdAt` descending then `id` descending. Deleted Users are excluded unless `withDeleted=true`; `withDeleted` is parsed with `z.stringbool()`, defaults to `false`, and an unrecognised value returns 400.
- `contracts/` exists but exports nothing yet.

**Validation**
- Nest 12's `StandardSchemaValidationPipe` is bound globally as `APP_PIPE` (so test apps get it too), with Zod 4 schemas passed via `@Body({ schema })` and `@Query({ schema })`. Without the pipe, `schema` is ignored (observed). Use the pipe's default 400 body. No transport-free `validate()` helper.

**CQRS and Swagger** (ADR 0003)
- Packages: `@nestjs/cqrs` and `@nestjs/swagger`. `CqrsModule.forRoot()` is registered once in `AppModule` as shared infrastructure.
- Controllers send commands through the `CommandBus` and queries through the `QueryBus`. Handlers are `@CommandHandler` / `@QueryHandler` classes implementing `ICommandHandler` / `IQueryHandler`. Command classes extend `Command<T>` and query classes extend `Query<T>`.
- One database and one `EntityManager` for both sides. Query handlers only read and never call `persist`/`flush`. A command returns only the id of what it created.
- A command wraps its validated body as `payload`; a query wraps its validated URL params as `queryParams`. Path params get their own constructor field, validated with `@Param({ schema })`.
- Slice files: `<use-case>.command.ts` / `.query.ts` / `.response.ts` / `.handler.ts` / `.controller.ts`. Schemas are named `<useCase>PayloadSchema` / `<useCase>QueryParamsSchema`, and their types are `z.output<>` of the schema.
- Swagger UI at `/swagger`, JSON at `/swagger-json`, built at runtime in `main.ts` only (test apps don't load it); no generated file in the repo.
- Swagger inputs (body, query, path params) come from the same Zod schemas the endpoints validate with. No second schema.
- Swagger responses are classes with `@ApiProperty() readonly x!: T` fields and `constructor(props: Self) { Object.assign(this, props) }`. Handlers pass an explicit object literal of the exposed fields, never the entity.
- Paging: `class Paginated<T> { constructor(readonly total: number, readonly items: T[]) }` with no swagger decorators, in `shared/application/`, beside a shared `paginationQueryParamsSchema` (limit default 20, min 1, max 100; offset default 0, min 0) that list queries `.extend()`. `@ApiPaginatedResponse(ItemClass)` in `shared/decorators/` uses `ApiExtraModels` plus an inline schema whose `items` points to the item class.
- DI ports: an `interface` for the type plus a `Symbol` token, injected with `@Inject(TOKEN)`.
- Not yet: Swagger docs for error responses, and a test of the Swagger document.

**Persistence and migrations** (ADR 0002)
- Packages: `@mikro-orm/core`, `@mikro-orm/pglite` (the official PGlite driver, which exports `EntityManager`), `@mikro-orm/nestjs`, `@mikro-orm/migrations` and `@mikro-orm/cli`, all 7.2.x except `@mikro-orm/nestjs` 7.1.x. Add `tsx` only if the CLI needs it to load the TypeScript config.
- App runtime: PGlite with a file data directory (`.data/pglite`, gitignored; PGlite won't create parent folders), overridable by env so tests use `memory://`. The env must be set before `AppModule` is imported.
- The root MikroORM config exports **one config per module**: `contextName` = the module name, entities = the base schema plus that module's entities, migrations path = the module's `persistence/migrations`, migrations `tableName` = `mikro_orm_migrations_<module>`, `emit: "ts"` (the default `js` emit writes CommonJS, which breaks in this ESM package).
- Developer workflow (manual, by design): `mikro-orm migration:create --context <module> -n <module>_<label>` and `mikro-orm migration:up --context <module>`. Exposed as package scripts. Migrations never run at app boot. Generate against `memory://`, because on a module's first run there is no snapshot yet and the diff would be taken against the live database. Commit each module's snapshot file.
- Ship the Users module's initial migration.
- Constraint names are hand-written in each schema: `uq_` / `idx_` / `fk_` / `ck_` + `<table>_<cols>`. No custom naming strategy and no custom migrator. Primary keys keep MikroORM's default name unless a clean per-entity option exists.
- Unverified (check during implementation, and stop and ask if it fails): a per-context migrations `tableName`; whether the CLI needs `tsx`; whether primary key names can be configured.

**Tooling**
- Node subpath import `#modules/*` in package.json `imports`, with conditions `source` → `./src/modules/*` and `default` → `./dist/modules/*`. Add tsconfig `customConditions: ["source"]` and `ssr.resolve.conditions: ["source", ...defaultServerConditions]` in both Vitest configs. Alias imports carry no extension. Relative imports keep the `.js` suffix (the Nest 12 ESM convention).
- Strict tsconfig: `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride`, `noImplicitReturns`, `noFallthroughCasesInSwitch`, `noPropertyAccessFromIndexSignature` and `verbatimModuleSyntax`. Drop `strictPropertyInitialization: false`. Do not enable `erasableSyntaxOnly`.
- `engines.node >= 24.16`, because `randomUUIDv7` needs it.
- oxlint `no-restricted-imports`:
  - The base rule allows `#modules/*` only into `contracts/` or `*.module`.
  - The features override adds a sibling-slice regex.
  - The domain/kernel override bans `@nestjs/*` and `@mikro-orm/*`.
  - Overrides **replace** the base options, so each must repeat the cross-module pattern.
  - Add `import/no-cycle`, and a `test/**` override that turns the boundary rules off.
  - Within a module, use relative imports. Importing your own module through the alias gets flagged.
- Vitest: unit glob `test/**/*.spec.ts`, e2e glob `test/**/*.e2e-spec.ts`.
- AGENTS.md: update the architecture section with the layout, boundaries, import style, naming convention and migration workflow.

## Testing Decisions

- A good test drives the system from outside and asserts observable behavior: HTTP status, response body, what a later request sees. Never assert on handler internals, ORM calls or SQL.
- **Seam 1 (main): HTTP against the real `AppModule`** via `Test.createTestingModule` + supertest on the NodeAdapter (prior art: the existing starter e2e test, which this replaces). Each test file gets a fresh `memory://` PGlite database built by running the real Users migrations.
  - provision-user: 201 with an id; the email is stored lower-cased (seen via the list); 400 for each malformed-body case; 409 on a duplicate live email; 201 when re-provisioning a Deleted User's email.
  - list-users: newest-first order; `limit`/`offset` paging and `total`; defaults; 400 on an invalid query (including `withDeleted=maybe`); Deleted User excluded from items and total by default and with `withDeleted=false`, included in both with `withDeleted=true`.
  - Deleted Users are seeded in test setup by setting `deletedAt` through the `EntityManager`, because there is no delete endpoint.
- **Seam 2: migrations.** On `memory://`, run the Users context's migrations up, then assert that the schema-update SQL for that context is empty. This catches entity/migration drift.
- No unit tests for now (preference for e2e). If any appear later, they go beside the e2e files under `test/modules/<context>/`.
- `pnpm lint` checks the boundaries, not a test.
- Done when `pnpm build`, `pnpm lint`, `pnpm test`, `pnpm test:e2e`, the type-check, `node dist/main.js` after migrating, and `migration:create`/`migration:up --context users` all succeed.

## Out of Scope

- Result pattern, `AppError` hierarchy, ProblemDetails (RFC 9457) filter.
- Outbox, domain or integration events, cross-module calls (`contracts/` stays empty).
- Real Postgres, Docker, testcontainers.
- Delete, deactivate, update or get-by-id User slices.
- Authentication and authorization; operator identity is not modeled.
- Transport-free `validate()` helper, a hand-written mediator (CQRS uses `@nestjs/cqrs`, ADR 0003).
- Separate read and write databases; Swagger docs for error responses; a test of the Swagger document.
- Custom naming strategy, custom migrator, running migrations at boot.
- Unit tests, health endpoint, TypeScript 7.

## Further Notes

- Prototype evidence lives in the session scratchpad (not durable). Key verified facts:
  - `#modules` alias with the `source` condition
  - oxlint patterns on `#modules` specifiers, and overrides replacing base options
  - the PGlite driver, plus migrations with `emit: "ts"`
  - abstract base schema plus an inherited `softDelete` filter
  - partial unique via `uniques.where`
  - NodeAdapter + supertest + `StandardSchemaValidationPipe` returning 400
  - per-context CLI isolation via `--context`
  - `randomUUIDv7` on Node 24.21
- Research basis: `docs/research/modular-clean-architecture.md`, `vertical-slice-and-result-pattern.md`, `mikro-orm-vsa-setup.md`, `validation-pipeline.md`.
