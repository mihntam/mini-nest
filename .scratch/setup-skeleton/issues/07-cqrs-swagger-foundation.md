# 07: CQRS and Swagger foundation

**What to build:** The app gains the shared infrastructure that the command and query slices will use. `@nestjs/cqrs` is wired once as shared infrastructure. Swagger UI is served at `<baseURL>/swagger`, with its document built at runtime and no generated file in the repo. The decision is recorded in a new ADR 0003, and the spec gains a CQRS + Swagger section. No slice changes behaviour yet. Decision source: the grilling session summarised below (Q1–Q22).

**Blocked by:** None (can start immediately)

**Status:** resolved

Decisions to record:
- **CQRS:** `@nestjs/cqrs`, with `CommandBus`/`QueryBus` and `@CommandHandler`/`@QueryHandler` classes implementing `ICommandHandler`/`IQueryHandler`. Command and query classes extend `Command<T>`/`Query<T>`.
- **Read and write sides:** one database and one `EntityManager`. Query handlers only read and never call `persist`/`flush`. A command returns only the id of what it created.
- **Wrapped input:** a command wraps its validated body as `payload`, and a query wraps its validated URL params as `queryParams`. Path params get their own constructor field, validated with `@Param({ schema })`.
- **Slice files:** `<use-case>.command.ts` / `.query.ts` / `.response.ts` / `.handler.ts` / `.controller.ts`. Schemas are named `<useCase>PayloadSchema` / `<useCase>QueryParamsSchema`, and their types `z.output<>` of the schema.
- **Swagger inputs:** body, query and path params are documented from the same Zod schemas the endpoints validate with. No second schema.
- **Swagger responses:** response shapes are classes with `@ApiProperty() readonly x!: T` fields and `constructor(props: Self) { Object.assign(this, props) }`. Handlers pass an explicit object literal of the fields they expose and never pass the entity.
- **Paging:** `class Paginated<T> { constructor(readonly total: number, readonly items: T[]) }`, with no swagger decorators, in `shared/application/`. `@ApiPaginatedResponse(ItemClass)` goes in `shared/decorators/` and uses `ApiExtraModels` plus an inline schema whose `items` points to the item class. A shared `paginationQueryParamsSchema` (limit default 20, max 100; offset default 0) lives in `shared/application/`, and list queries `.extend()` it.
- **Not yet:** no Swagger docs for error responses, and no test of the Swagger document.
- **DI ports:** an `interface` for the type plus a `Symbol` token, injected with `@Inject(TOKEN)`.

- [x] `@nestjs/cqrs` and `@nestjs/swagger` are added at the newest versions outside pnpm's 24-hour `minimumReleaseAge`. Research notes: `/tmp/claude-1000/-home-mihntam-Workspace-mini-nest/16a1050b-8fe3-45e6-92bd-5467f50578ad/scratchpad/swagger-zod-research.md`, which may be gone; the facts above are enough.
- [x] `CqrsModule` is registered once in `AppModule`, as shared infrastructure.
- [x] Swagger is set up in `main.ts` only, so test apps built from `AppModule` don't depend on it. The UI is at `/swagger`, and the runtime JSON is at the swagger default next to it.
- [x] The running app (`node dist/main.js`) answers `GET /swagger` with 200. The document lists the existing endpoints, and body and query params come from their Zod schemas.
- [x] ADR 0003 records CQRS with `@nestjs/cqrs` and why, and replaces the spec's "no mediator or dispatcher, `@nestjs/cqrs`" out-of-scope line.
- [x] The spec gains a "CQRS and Swagger" section with the decisions above, and its Out of Scope list is updated.
- [x] `pnpm build`, `rtk bypass pnpm lint`, `pnpm exec tsc --noEmit` and `pnpm test:e2e` pass, with the existing tests unchanged.

## Comments

- Added `@nestjs/cqrs@^12.1.3` and `@nestjs/swagger@^12.1.2` (swagger 12.1.3 was under 24h old). `CqrsModule.forRoot()` is in `AppModule`; `main.ts` serves Swagger UI at `/swagger` and JSON at `/swagger-json`, with the document built at runtime.
- Checked on `node dist/main.js` after `migration:up`: `GET /swagger` is 200, and the document lists `GET /users` (limit/offset from Zod) and `POST /users` (body from Zod) through the built-in Standard Schema support, with no custom converter.
- ADR 0003 written; the spec gained "CQRS and Swagger" and its Out of Scope line was replaced. No new tests (the ticket rules out a Swagger document test); existing e2e tests unchanged and green. `Paginated`, `paginationQueryParamsSchema` and `@ApiPaginatedResponse` are left to ticket 09.
