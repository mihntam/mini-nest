# CQRS with `@nestjs/cqrs`, Swagger from the validation schemas

Slices dispatch through `@nestjs/cqrs`. A controller builds a command or a query and sends it through the `CommandBus` or `QueryBus`. A `@CommandHandler` or `@QueryHandler` class implementing `ICommandHandler` or `IQueryHandler` handles it. Command classes extend `Command<T>` and query classes extend `Query<T>`, so the bus result is typed. `CqrsModule.forRoot()` is registered once in `AppModule` as shared infrastructure.

The split is logical, not physical: one database and one `EntityManager` serve both sides. Query handlers only read and never call `persist` or `flush`. A command returns only the id of what it created; callers read state back through a query.

Swagger UI is served at `/swagger` and its JSON at the Swagger default next to it (`/swagger-json`). The document is built at runtime in `main.ts` only, so test apps built from `AppModule` do not depend on it, and no generated file is committed. Bodies, query params and path params are documented from the same Zod schemas the endpoints validate with, through `@nestjs/swagger`'s Standard Schema support. Response shapes are classes with `@ApiProperty()` fields, because Swagger needs runtime metadata that a `type` does not carry.

We chose `@nestjs/cqrs` because it is the framework's own bus: handlers are ordinary providers discovered by Nest, there is no extra dependency to keep in step with Nest majors, and `Command<T>` / `Query<T>` give a typed result without a hand-written mediator. Splitting commands from queries makes the read-only rule visible in the class a slice extends.

## Considered Options

- **Controller calls the handler directly (the skeleton's first shape).** Simplest, but nothing marks a slice as read-only or write, and there is no single dispatch point for later cross-cutting behaviour.
- **A hand-written mediator.** Rejected: it re-implements what `@nestjs/cqrs` already ships, with no typed-result advantage.
- **Separate read and write stores.** Rejected as too heavy for one context; revisit if read load needs its own model.
- **Swagger from class DTOs with `class-validator`.** Rejected: it would mean a second schema beside the Zod one that validates.

## Consequences

- Slice files are `<use-case>.command.ts` or `.query.ts`, `.response.ts`, `.handler.ts` and `.controller.ts`. A command wraps its validated body as `payload`; a query wraps its validated URL params as `queryParams`. Path params get their own constructor field, validated with `@Param({ schema })`. Schemas are named `<useCase>PayloadSchema` / `<useCase>QueryParamsSchema`, typed by `z.output<>`.
- Response classes use `readonly x!: T` fields and `constructor(props: Self) { Object.assign(this, props) }`. Handlers pass an explicit object literal of the exposed fields, never the entity.
- Paging uses a swagger-free `Paginated<T>` and a shared `paginationQueryParamsSchema` in `shared/application/`, documented with `@ApiPaginatedResponse(ItemClass)` from `shared/decorators/`.
- DI ports are an `interface` plus a `Symbol` token, injected with `@Inject(TOKEN)`. This amends ADR 0001, whose Consequences call for an abstract-class port.
- Error responses are not documented in Swagger yet, and no test asserts the Swagger document.
