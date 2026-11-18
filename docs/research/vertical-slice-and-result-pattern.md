# Vertical slices, direct ORM access and the Result pattern for this NestJS 12 repo

Researched 2026-11-18. This note follows on from `docs/research/modular-clean-architecture.md`. Primary sources only:

- Repos, shallow-cloned at HEAD: `SSWConsulting/SSW.VerticalSliceArchitecture` (`aa99966`, 2026-11-17), `SSWConsulting/SSW.CleanArchitecture` (`5bcf1fe`, 2026-11-17), `jasontaylordev/CleanArchitecture` (`9e1042b`, 2026-11-17), `amantinband/error-or` (`d7cdea2`), `altmann/FluentResults`, `ardalis/Result`, `supermacro/neverthrow`, `lune-climate/ts-results-es`, `traverse1984/oxide.ts`, and `nestjs/docs.nestjs.com` (`7b56f80`).
- Jimmy Bogard's original VSA post, Microsoft Learn (.NET architecture guide, EF Core docs, exception guidance, ASP.NET Core error handling), RFC 9457.
- `npm view` for package versions.

"Observed" means I ran it in a throwaway copy of this repo outside the repo, with TypeScript 6.0.3, `@nestjs/cli` 12.0.12, `@nestjs/common` 12.4.0, Vitest 4.1.12, oxlint 1.92.0, MikroORM 7.2.10 and SQLite, plus the strict tsconfig profile from the previous note. No project files were changed.

## Recommendation

**Use a hybrid. Keep the modular monolith, but replace the per-module layers with vertical slices. Inject the ORM directly into slices, and return a `Result` for expected failures.** Concretely:

1. **Module boundaries stay exactly as proposed before.** That means one Nest module per bounded context, a public `contracts/` folder, cross-module calls through abstract-class ports, and oxlint import rules. VSA is a way to organise code *inside* a module. It does not replace the module boundaries.
2. **Inside a module, replace `application/` + `presentation/` with `features/<use-case>/`.** Each slice folder holds a controller, a handler, and its request/response classes. Slices never import each other. SSW enforces the same rule with an architecture test (`Slices_Should_NotDependOnOtherSlices`). I observed oxlint enforcing it here.
3. **Keep `domain/` per module, framework-free.** SSW's VSA template keeps its aggregates, specs and errors in a shared `Common/Domain/`, not inside slices. Behaviour with invariants still lives on the aggregate.
4. **Drop per-aggregate repositories by default. Slices inject the ORM's unit of work directly**, as SSW VSA endpoints inject `ApplicationDbContext`. For this repo's "class as token" rule, the best fit is **MikroORM's `EntityManager`**. It is a class token (no `@Inject`), and it implements Unit of Work and Identity Map, which makes it the closest analogue of `DbContext` (section 4). Keep an abstract-class port only where it earns its keep (section 7): cross-module APIs, external systems, clocks and ids, and an aggregate whose persistence is genuinely complex.
5. **Use a small hand-rolled `Result<T, E>` (about 60 lines, OOP, discriminated union) for expected failures**, with an abstract `AppError` hierarchy whose `kind` plays the role of ErrorOr's `ErrorType`. Exceptions remain for bugs and infrastructure failures. Controllers unwrap the `Result` at the edge (`getOrThrow`). A single global `ProblemDetailsFilter` renders every error as RFC 9457 `application/problem+json`.
6. **Don't adopt `@nestjs/cqrs` for request handling.** Inject the handler into the controller directly. Revisit `EventBus` later for in-process domain or integration events between modules.

The end-to-end prototype in section 8 was observed working: it type-checks under the strict profile, its unit and e2e tests pass against real SQLite, `nest build` works, `node dist/main.js` serves problem+json, and it lints clean.

## Diagrams

### Request flow through one slice

```
HTTP POST /users {email, displayName}
        │
        ▼
┌─────────────────────────────────────────────────────────────────────┐
│ UsersModule                                                         │
│  features/register-user/                                            │
│  ┌──────────────────────────┐  command  ┌──────────────────────────┐ │
│  │ RegisterUserController   │──────────▶│ RegisterUserHandler      │ │
│  │ (thin: map body→command, │           │  ctor(em: EntityManager) │ │
│  │  Result→response/throw)  │◀──────────│  returns Result<id, Err> │ │
│  └──────────────────────────┘  Result   └───────┬──────────┬───────┘ │
│                                                 │ uses     │ uses    │
│                                   ┌─────────────▼───┐  ┌───▼───────┐ │
│                                   │ domain/         │  │ EntityMgr │ │
│                                   │ Email.parse()   │  │ count()   │ │
│                                   │ User.register() │  │ persist() │ │
│                                   │ AppError types  │  │ flush()   │ │
│                                   └─────────────────┘  └─────┬─────┘ │
│  persistence/user.schema.ts  (EntitySchema mapping) ─────────┘       │
└─────────────────────────────────────────────────────────────────────┘
        │ 201 {id}                     flush() = one transaction (UoW)
        ▼
✗ forbidden: slice → other slice, domain → @nestjs / @mikro-orm,
             slice → another module's domain/ features/ persistence/
```

### Result → HTTP mapping

```
handler returns Result<T, AppError>
        │
        ├─ Ok(value) ─────────────▶ controller returns DTO ──▶ 200/201 + JSON
        │
        └─ Err(appError)
              │ result.getOrThrow(ProblemDetailsException.fromAppError)
              ▼
     kind ──▶ status          type = "urn:problem:<code>", title, detail, code
     validation   400
     unauthorized 401         ProblemDetailsException extends HttpException
     forbidden    403                      │
     not_found    404                      ▼
     conflict     409         ProblemDetailsFilter (@Catch(), APP_FILTER)
                                ├─ ProblemDetailsException → its problem
                                ├─ other HttpException (pipes, 404 route)
                                │     → {type:"about:blank", status, detail}
                                └─ anything else → log + 500, no details leaked
                                           │
                                           ▼
                          Content-Type: application/problem+json (+ instance)
```

---

## 1. What SSW.VerticalSliceArchitecture actually does

| Question | Finding | Source (repo `aa99966`) |
|---|---|---|
| Libraries | `FastEndpoints` 9.0.0, `ErrorOr` 2.1.1, `Ardalis.Specification.EntityFrameworkCore` 9.3.1, `Vogen` 8.0.7, EF Core 11. **No MediatR.** FluentValidation comes in through FastEndpoints ("Automatic validation with FluentValidation") | `Directory.Packages.props`, `src/WebApi/WebApi.csproj`, `README.md` |
| Why no MediatR | FastEndpoints ADR: "Remove reliance on MediatR (which has now gone commercial)" | `docs/adr/20251018-api-use-fastendpoints-instead-of-minimal-apis.md` |
| Slice layout | `Features/{Feature}/{UseCase}/` holding `{UseCase}Endpoint.cs`, `Request`, `Response`, `RequestValidator`, `Summary`. "Folder per slice, one file per class" | `.claude/rules/architecture.md`; `docs/adr/20260515-vertical-slices-use-a-folder-per-slice.md` |
| Handler injects DbContext? | **Yes, directly, as the concrete class.** There is no separate handler: the FastEndpoints endpoint *is* the handler. `public class ExecuteMissionEndpoint(ApplicationDbContext dbContext) : Endpoint<ExecuteMissionRequest>` | `src/WebApi/Features/Teams/ExecuteMission/ExecuteMissionEndpoint.cs` |
| Enforced? | Architecture tests `Endpoints_Should_OnlyDependOnApplicationDbContext` ("endpoints must take ApplicationDbContext, not the DbContext base type or a second DbContext") and `Slices_Should_NotDependOnOtherSlices` | `tests/WebApi.ArchitectureTests/FeatureTests.cs` |
| Repositories? | **None.** The glossary entry for Specification says "_Avoid_: Repository, query object, filter". The domain rules say the single-result marker "only matters to the Ardalis repository, which this template doesn't use" | `CONTEXT.md`; `.claude/rules/domain.md` |
| Specifications? | **Yes.** One `{Aggregate}Spec : Specification<T>` per aggregate with static factories, applied as `dbContext.Heroes.WithSpecification(HeroSpec.ById(heroId))`. Rule: "Loading aggregates without an Ardalis spec → silently missing related data" | `docs/adr/20260612-use-aggregate-specification-classes-with-factory-methods.md`; `.claude/rules/architecture.md` |
| Where the domain lives | `src/WebApi/Common/Domain/{Heroes,Teams}/` (aggregate, errors, spec). It is shared by slices, not per slice | file tree |
| Result usage | Aggregate methods return `ErrorOr<Success>`, e.g. `Team.ExecuteMission` returns `TeamErrors.NotAvailable`. Errors are static `Error.Conflict(...)`/`Error.NotFound(...)` | `Common/Domain/Teams/Team.cs`, `TeamErrors.cs` |
| Error → HTTP | The endpoint copies errors into FastEndpoints (`AddError` + `Send.ErrorsAsync`) or calls `Send.NotFoundAsync`. `AddProblemDetails` adds `instance`, `requestId` and `traceId` | `ExecuteMissionEndpoint.cs`; `Host/Extensions/CustomProblemDetailsExt.cs` |
| Testing | Integration tests per endpoint against SQL Server in Testcontainers plus Respawn ("No Entity Framework mocking required", "No need for In-memory database provider"). Unit tests cover only domain and validators | `README.md`; `tests/WebApi.IntegrationTests/Common/Infrastructure/Database/SqlServerContainer.cs` |

**Note:** the VSA repo has **no ADR** that argues against repositories. The reasoning lives in the sibling Clean Architecture template (section 2), and the VSA template inherits the outcome. The SSW rule page for VSA only says it "groups code by user action, not by shared controller, service, or repository layers" ([ssw.com.au/rules/vertical-slice-architecture](https://www.ssw.com.au/rules/vertical-slice-architecture)).

## 2. The Clean Architecture templates compared

**SSW.CleanArchitecture** (`5bcf1fe`) uses MediatR 14.1.0, ErrorOr 2.0.1, Ardalis.Specification 9.3.1 and FluentValidation 12.1.1 (`Directory.Packages.props`).

- Handlers inject `IApplicationDbContext`, an interface exposing `DbSet<Hero>`, `DbSet<Team>` and `SaveChangesAsync` (`src/Application/Common/Interfaces/IApplicationDbContext.cs`). The `ExecuteMissionCommandHandler` body is nearly identical to the VSA endpoint's (`src/Application/UseCases/Teams/Commands/ExecuteMission/ExecuteMissionCommand.cs`).
- ADR **"Use EF Core and Specifications in Commands and Queries"** (`docs/adr/20230612-…`):
  - Context: repositories + specs "did not allow for efficient data retrieval from the database. It also provided an abstraction layer that was not providing a huge amount of value."
  - The rejected option: Ardalis repositories "Cannot efficiently project onto DTO".
  - Accepted consequences: "Unable to unit test commands and queries. Will need to leverage integration tests due to EF Core" and "Application will depend on `Microsoft.EntityFrameworkCore`".
- ADR **"Use Results Pattern Over Exceptions"** (`docs/adr/20240605-…`): "exceptions should only be used for exceptional circumstances, and NOT for flow control". The listed cons are "More verbose code" and "It's possible to forget to check specific results".
- ErrorOr → HTTP: `CustomResult.Problem` maps `Conflict`→409, `Validation`→400 (as `ValidationProblem` when every error is a validation error), `NotFound`→404, and anything else→500 (`src/WebApi/Extensions/CustomResult.cs`).

**jasontaylordev/CleanArchitecture** (`9e1042b`) uses MediatR 15.0.0, FluentValidation, AutoMapper and Ardalis.GuardClauses, with **no Result library** (`Directory.Packages.props`).

- Handlers inject `IApplicationDbContext` (`DbSet<TodoList>`, `DbSet<TodoItem>`, `SaveChangesAsync`) and contain no repository (`src/Application/Common/Interfaces/IApplicationDbContext.cs`, `src/Application/TodoItems/Commands/CreateTodoItem/CreateTodoItem.cs`). A grep for `Repository` in `src/**/*.cs` found nothing.
- Failures are exceptions, mapped centrally: `ValidationException`→400 and `NotFoundException`→404 in `src/Web/Infrastructure/ProblemDetailsExceptionHandler.cs`.

**Takeaway:** all three templates let use-case code talk to the EF `DbContext`, either directly or behind a thin interface that still exposes `DbSet<T>`. None of them wraps it in per-aggregate repositories. They differ on Result vs exceptions: both SSW templates use ErrorOr, while Jason Taylor's uses exceptions and a central handler.

## 3. Primary sources on VSA and repositories

- **Jimmy Bogard, "Vertical Slice Architecture" (2018-04-19)** ([jimmybogard.com/vertical-slice-architecture](https://www.jimmybogard.com/vertical-slice-architecture/)):
  - "Minimize coupling between slices, and maximize coupling in a slice."
  - "we don't need any kind of 'shared' layer abstractions like repositories, services, controllers."
  - "each of our vertical slices can decide for itself how to best fulfill the request."
  - Start with Transaction Script and "refactor to the patterns that emerges from code smells". This needs a team that can spot when a service is doing too much "to push logic to the domain".
  - He criticises layered designs as "mock-heavy".
- **Microsoft Learn, "Designing the infrastructure persistence layer"** ([link](https://learn.microsoft.com/en-us/dotnet/architecture/microservices/microservice-ddd-cqrs-patterns/infrastructure-persistence-layer-design); page `ms.date` 2018-10-08):
  - "EF DbContext implements both the Repository and the Unit of Work patterns."
  - Where repositories are used: "you should only define one repository for each aggregate root". Queries may go through "other channels … because queries don't change the state of the database".
  - Pro-repository: "makes it easier to test your application logic" with mocks, and decorators make it easy to add "caching, logging, and error handling", "multiple repository adapters".
  - Section **"Repositories shouldn't be mandatory"**: "it isn't an essential pattern to implement in a DDD design or even in general .NET development". It quotes Bogard: "they hide the important details of the underlying persistence mechanism … I don't usually want to mock my repositories – I still need to have that integration test with the real thing." It concludes: "Repositories might be useful, but they are not critical for your DDD design in the way that the Aggregate pattern and a rich domain model are. Therefore, use the Repository pattern or not, as you see fit."
- **EF Core, "DbContext Lifetime"** ([link](https://learn.microsoft.com/en-us/ef/core/dbcontext-configuration/)):
  - "A `DbContext` instance is designed to be used for a *single* unit-of-work."
  - "In many web applications, each HTTP request corresponds to a single unit-of-work", so the default is a scoped, per-request context. Its sample injects `ApplicationDbContext` straight into a controller.
- **EF Core, "Choosing a testing strategy"** ([link](https://learn.microsoft.com/en-us/ef/core/testing/choosing-a-testing-strategy)):
  - "We recommend that developers have good test coverage of their application running against their actual production database system."
  - The in-memory provider is "highly discouraged". Mocking `DbSet` for queries "should generally be avoided".
  - If you need a test double, "a repository layer is the only approach allowing the comprehensive and reliable stubbing/mocking of the data layer. However, that approach has a significant cost". It also requires the repository not to expose `IQueryable`.
  - Repositories "ensure all data access code is concentrated in one place" and help when supporting "more than one database".
  - On speed: "Testcontainers can help", and EF Core itself runs "over 30,000 tests against SQL Server" in minutes.

## 4. The TypeScript equivalent of "use the DbContext directly"

What each Nest data integration injects, from the Nest docs source (`content/data/*.md`):

| ORM | What you inject | Token | Unit of Work / change tracking | Fit for "class as token" |
|---|---|---|---|---|
| **MikroORM** (`@mikro-orm/nestjs` 7.1.0, core 7.2.10) | `EntityManager` (and `MikroORM`) | **Class.** `constructor(private readonly em: EntityManager)`. "The generic classes exported by `@mikro-orm/core` are registered as injection tokens as well" | Yes. Docs: "based on the Data Mapper, Unit of Work, and Identity Map patterns". `em.flush()` "writes all pending changes … in a single transaction". A request context (EM fork) is created per HTTP request by middleware | **Best.** Observed: the `@mikro-orm/core` `EntityManager` resolved with no `@Inject` |
| **Prisma** (`@prisma/client` 7.10.1) | Your own `PrismaService extends PrismaClient` (`@Injectable`) | **Class** (your subclass) | No change tracking. Each call is a query. Transactions via `$transaction([...])` or an interactive `$transaction(async (tx) => …)` | Good for DI. More mapping code is needed to load and save aggregates (inference) |
| **TypeORM** (`@nestjs/typeorm` 12.0.3, `typeorm` 1.1.3) | `DataSource` / `EntityManager` (class tokens), or per-entity `Repository<User>` | `Repository<T>` **needs `@InjectRepository(User)`**, because generics are erased (see the previous note, §3) | `EntityManager.save`. The docs recommend `QueryRunner` for transactions | OK if you inject `DataSource`/`EntityManager`. Per-entity repos break the no-`@Inject` style |
| **Drizzle** (`@nestjs/drizzle` 0.0.2) | `NodePgDatabase` | **Needs `@InjectDrizzle()`**, and the type is `import type`, so it is not a class token | None. A SQL-like builder with `db.transaction(tx => …)` | Poor fit for the stated rule. The package is also brand new (0.0.2) |

Why MikroORM is the closest to `DbContext`, and how it fits the earlier recommendations:

- It has the same mental model: load tracked entities, call domain methods, then `flush()`. That is the SSW flow of `Find` → `team.ExecuteMission()` → `SaveChangesAsync()`.
- **The domain can stay decorator-free.** Use `EntitySchema` with `class: User` in `persistence/` instead of decorators on the entity, as EF's `IEntityTypeConfiguration<T>` does. Observed: this works, and the existing "domain imports no `@mikro-orm/*`" lint rule passes.
  - Caveat (observed): the entity class needs a **public** constructor, because `EntityCtor` is `abstract new (...args) => T` (`@mikro-orm/core/typings.d.ts`). Use a static `register()` factory by convention.
- If you prefer decorators: MikroORM v7 moved them to `@mikro-orm/decorators/legacy` for Nest's experimental decorators (Nest docs, MikroORM "Hint"). The domain would then import an ORM package, which breaks the framework-free domain rule.

**Opinion:** for the *read* side, any of them is fine. Project directly into the response shape (the prototype uses `em.findOne(User, { id }, { fields: [...] })`). That is the "efficient projection" argument in SSW's ADR.

**ORM choice is still an ADR.** I validated MikroORM + SQLite only. I did not compare performance, migrations or Postgres behaviour.

## 5. Result pattern: sources and options

### Why return values for expected failures

- Microsoft, "Best practices for exceptions" ([link](https://learn.microsoft.com/en-us/dotnet/standard/exceptions/best-practices-for-exceptions); `ms.date` 2025-10-22), section "Handle common conditions to avoid exceptions": "Check for error conditions in code if the event happens routinely and could be considered part of normal execution." It also says "Use exception handling if the event doesn't occur often, that is, if the event is truly exceptional". And: "A common error case can be considered a normal flow of control. By returning `null` (or default) in these cases, you minimize the performance impact".
- Framework Design Guidelines, "Exception Throwing" ([link](https://learn.microsoft.com/en-us/dotnet/standard/design-guidelines/exception-throwing)): "❌ DO NOT use exceptions for the normal flow of control, if possible". **But** the same page also says "❌ DO NOT return error codes. Exceptions are the primary means of reporting errors in frameworks." It describes itself as 2008 guidance for *framework* APIs that "may be out-of-date". **So Microsoft's guidance is mixed.** It is pro-exception for library contracts and pro-check for routine conditions. A Result type is a typed version of the latter.
- SSW CA ADR (above): Result over exceptions, for "Explicit flow control" and the "Principle of Least Astonishment".

### .NET libraries (READMEs)

| Library | Shape | HTTP mapping | Source |
|---|---|---|---|
| ErrorOr (used by both SSW templates) | "A simple, fluent discriminated union of an error or a result". Supports multiple errors, `Match`/`Then`/`Else`. `ErrorType` = Failure, Unexpected, Validation, Conflict, NotFound, Unauthorized, Forbidden | None built in. SSW maps it themselves (`CustomResult.cs`) | `error-or/README.md`, `src/Errors/ErrorType.cs` |
| FluentResults | "returns an object indicating success or failure of an operation instead of throwing/using exceptions". Multiple errors, OO `Error`/`Success` classes with metadata and causal chains | `FluentResults.Extensions.AspNetCore` (separate package) | `FluentResults/README.md` |
| Ardalis.Result | `Result<T>.NotFound()`, `.Invalid(...)`, … a status-carrying result | `[TranslateResultToActionResult]`, `ToActionResult`, `ToMinimalApiResult`, and a `ResultStatus`→`HttpStatusCode` map | `Result/README.md` |

### HTTP mapping standard

- RFC 9457 ([rfc-editor.org/rfc/rfc9457](https://www.rfc-editor.org/rfc/rfc9457.html), July 2023) "obsoletes RFC 7807". The media type is `application/problem+json`. The members are `type` (URI reference, defaults to "about:blank"), `status`, `title`, `detail` and `instance`. Extension members are allowed, and clients "MUST ignore any such extensions that they don't recognize".
- ASP.NET Core implements it with `AddProblemDetails()` / `IProblemDetailsService` ([Handle errors in ASP.NET Core APIs](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/error-handling-api)).
- **Nest has no built-in problem+json.** Built-in `HttpException`s render `{ statusCode, message, error }`, plus an optional `errorCode` (`content/exception-filters.md`; `errorCode` is present in installed `@nestjs/common` 12.4.0 `http.exception.d.ts`). The Nest docs show an RFC 9457 filter only as an example, in the i18n chapter (`content/application/i18n.md`, `ProblemDetailsFilter` with `setHeader(..., 'application/problem+json')`).

### TypeScript Result libraries

| Package | Latest / last publish | Notes | Source |
|---|---|---|---|
| `neverthrow` | 8.2.0 / 2025-02-21 (repo last commit 2026-02-14) | `Ok`/`Err` plus a thenable `ResultAsync`. Recommends `eslint-plugin-neverthrow`, an ESLint plugin. **Not checked** whether oxlint can run it | npm, README |
| `ts-results-es` | 7.1.0 / 2026-07-01 | "A TypeScript implementation of Rust's Result and Option" | npm, README |
| `effect` | 4.1.4 / 2026-11-11 | v4 ships a `Result` module ("`Success<A, E>` … `Failure<A, E>`", `@since 4.0.0`). v3.22.4 had `Either`. A whole effect system: large conceptual cost if you only want Result | `npm pack effect@4.1.4` → `dist/Result.d.ts`; `npm view effect@3 exports` |
| `oxide.ts` | 1.1.0 / 2022-10-25 (repo last commit the same day) | Rust Option/Result, zero deps. **Appears unmaintained** | npm, repo |

**Verdict (opinion):** hand-roll it. What this repo needs is small: discriminate, `map`/`andThen`/`match`, and unwrap at the edge. Classes give `instanceof`, a shared abstract base with methods, and the strong-OOP feel the user wants. The `ok: true/false` literal discriminant gives the compiler narrowing without casts (observed). Revisit `neverthrow` only if you end up writing many async chains (`ResultAsync`).

## 6. Mapping a Result to Nest HTTP responses

There are two places it could happen:

- **Interceptor that inspects return values** (`Result` → status). Not recommended (opinion). The controller's declared return type would become `Result<…>`, `@HttpCode` and OpenAPI metadata would stop describing the real response, and it is magic.
- **Recommended: unwrap in the controller and render in one filter.** The controller does `result.getOrThrow(ProblemDetailsException.fromAppError)`. `ProblemDetailsException extends HttpException`, so it is idiomatic Nest. The docs recommend custom exceptions "inherit from the base `HttpException` class" so the built-in handler recognises them. `HttpException` extends `IntrinsicException`, and the docs note that this type is never logged as an error, which suits expected failures (`content/exception-filters.md`). One `@Catch()` filter is registered via `APP_FILTER`, which allows DI ("register a global-scoped filter directly from any module", same page). It turns everything into problem+json.

**Observed:**
- Conflict → `409` with exactly `{type, title, status, detail, code, instance}` and `Content-Type: application/problem+json`.
- Validation → `400`, not-found → `404`.
- `ParseUUIDPipe` errors and other built-in `HttpException`s also come out as problem+json.
- oxlint's `unbound-method` warned on passing the static `fromAppError` as a callback. Declaring `this: void` on it fixed that.

## 7. Trade-offs: when a repository (or port) still earns its keep

| Situation | Direct ORM in slice | Abstract-class repository/port | Basis |
|---|---|---|---|
| CRUD-ish slice, read/projection queries | ✅ simplest, efficient projections | ❌ extra layer; generic repos can't project well | SSW CA ADR (projection); MS Learn: queries may bypass repositories |
| Aggregate with invariants | ✅ fine as long as the *aggregate* enforces them and is loaded consistently. SSW uses one spec class per aggregate for loading. In TS, a static loader on `persistence/` (e.g. `UserQueries.byId(em, id)`) plays that role (opinion) | ✅ when loading/saving the aggregate is involved (many relations, mapping to non-entity rows) or there are several write paths | MS Learn: "the Aggregate pattern and a rich domain model" matter more than repositories |
| Swapping persistence / multiple DBs | ❌ | ✅ | EF testing page: repositories help "support more than one database"; MS Learn: "multiple repository adapters" |
| Unit tests without a DB | ❌ only integration tests (SSW accepted this) | ✅ "the only approach allowing the comprehensive and reliable stubbing" | EF Core testing strategy; SSW CA ADR consequences |
| Cross-module access | ❌ never touch another module's entities | ✅ always through an exported abstract class in `contracts/` | Previous note §2; Nest module encapsulation |
| Clock, id generator, email, payment gateway | n/a | ✅ abstract-class ports, as before | Previous note |
| Decorated cross-cutting (caching, logging) around data access | ⚠️ ad hoc | ✅ decorator pattern | MS Learn: "Decorators or Proxies" |

**Testing with direct ORM.** Follow EF Core's advice and test against a real database:
- Domain logic stays pure and fast to unit-test (observed: `Email.parse` returns `Err`, no DB).
- Slices get e2e/integration tests. Observed: four e2e tests against in-memory SQLite through the real `AppModule` ran in about 0.3 s.
- **Caveat** (EF Core page, applies by analogy): SQLite differs from production databases, e.g. case sensitivity and provider-specific SQL. For production parity use the real engine in a container. A Node `testcontainers` package exists, but I did **not** evaluate it here.

---

## 8. Proposed layout and a slice using Result (observed working)

```
src/
├── main.ts
├── app.module.ts                    # ORM root config, APP_FILTER, imports context modules
├── shared/                          # framework-light kernel shared by all modules
│   ├── result.ts                    # Result<T, E>, Ok, Err
│   ├── app-error.ts                 # abstract AppError + ErrorKind
│   └── http/
│       ├── problem-details.ts       # ProblemDetailsException (kind → status)
│       └── problem-details.filter.ts
└── modules/
    └── users/
        ├── users.module.ts          # composition root: slice controllers + handlers (+ ports)
        ├── contracts/               # ONLY folder other modules import (abstract-class ports)
        ├── domain/                  # aggregates, value objects, AppError subclasses
        │   ├── user.ts              #   no @nestjs, no @mikro-orm (lint-enforced)
        │   └── user.errors.ts
        ├── persistence/             # EntitySchema mappings, reusable aggregate loaders, migrations
        │   └── user.schema.ts
        └── features/                # one folder per use case; slices never import each other
            ├── register-user/
            │   ├── register-user.controller.ts
            │   ├── register-user.handler.ts
            │   ├── register-user.request.ts
            │   └── register-user.response.ts
            └── get-user/
                ├── get-user.controller.ts
                ├── get-user.handler.ts
                └── get-user.response.ts
test/
└── users.e2e-spec.ts                # real DB, real AppModule
```

Compared with the previous note:
- `application/` + `presentation/` → `features/<slice>/`.
- `infrastructure/` → `persistence/`, plus adapters for ports if any.
- `UserRepository` is gone. `contracts/` and abstract-class ports are unchanged.
- tsconfig `paths` gains `"@shared/*": ["./src/shared/*"]` next to `@modules/*`. This is needed because the "don't climb out of the module" lint rule forbids `../../../../shared`.
- Observed: `nest build` rewrote both aliases, and Vitest resolved them.

The prototype kept the request/response classes inside the controller file and the whole get-user slice in one file. Splitting them one class per file, as SSW's ADR does, changes nothing at runtime.

**`src/shared/result.ts`**

```ts
abstract class ResultBase<T, E> {
    public abstract readonly ok: boolean;

    public map<U>(this: Result<T, E>, fn: (value: T) => U): Result<U, E> {
        return this.ok ? new Ok(fn(this.value)) : new Err(this.error);
    }

    public andThen<U, F>(this: Result<T, E>, fn: (value: T) => Result<U, F>): Result<U, E | F> {
        return this.ok ? fn(this.value) : new Err(this.error);
    }

    public match<R>(this: Result<T, E>, arms: { ok: (value: T) => R; err: (error: E) => R }): R {
        return this.ok ? arms.ok(this.value) : arms.err(this.error);
    }

    /** For the edge of the app (controllers): turn the error into an exception Nest understands. */
    public getOrThrow(this: Result<T, E>, toException: (error: E) => Error): T {
        if (this.ok) {
            return this.value;
        }
        throw toException(this.error);
    }
}

export class Ok<T, E> extends ResultBase<T, E> {
    public readonly ok = true;

    public constructor(public readonly value: T) {
        super();
    }
}

export class Err<T, E> extends ResultBase<T, E> {
    public readonly ok = false;

    public constructor(public readonly error: E) {
        super();
    }
}

export type Result<T, E> = Ok<T, E> | Err<T, E>;

// Same name as the type: `Result.ok(...)` / `Result.err(...)` read like static factories.
export const Result = {
    ok<T>(value: T): Result<T, never> {
        return new Ok(value);
    },
    err<E>(error: E): Result<never, E> {
        return new Err(error);
    },
} as const;
```

(The prototype also has `mapErr`. The `this: Result<T, E>` parameter is what lets the base-class methods narrow on `ok`.)

**`src/shared/app-error.ts`** and the kind → status map (`src/shared/http/problem-details.ts`, abridged)

```ts
export type ErrorKind = "validation" | "not_found" | "conflict" | "unauthorized" | "forbidden";

// Returned, never thrown, so it is not an Error subclass and carries no stack trace.
export abstract class AppError {
    public abstract readonly kind: ErrorKind;
    public abstract readonly code: string; // stable, e.g. "users.email_already_registered"
    public abstract readonly detail: string;
}

const statusByKind = {
    validation: HttpStatus.BAD_REQUEST,
    unauthorized: HttpStatus.UNAUTHORIZED,
    forbidden: HttpStatus.FORBIDDEN,
    not_found: HttpStatus.NOT_FOUND,
    conflict: HttpStatus.CONFLICT,
} as const satisfies Record<ErrorKind, HttpStatus>; // a new kind won't compile until mapped

export class ProblemDetailsException extends HttpException {
    public constructor(public readonly problem: ProblemDetails) {
        super(problem, problem.status);
    }

    public static fromAppError(this: void, error: AppError): ProblemDetailsException {
        return new ProblemDetailsException({
            type: `urn:problem:${error.code}`,
            title: titleByKind[error.kind],
            status: statusByKind[error.kind],
            detail: error.detail,
            code: error.code,
        });
    }
}
```

**`src/modules/users/domain/user.errors.ts`** (one of three)

```ts
export class EmailAlreadyRegistered extends AppError {
    public readonly kind = "conflict";
    public readonly code = "users.email_already_registered";
    public readonly detail: string;

    public constructor(email: string) {
        super();
        this.detail = `${email} is already registered.`;
    }
}
```

**`src/modules/users/features/register-user/register-user.handler.ts`**

```ts
import { randomUUID } from "node:crypto";
import { EntityManager } from "@mikro-orm/core"; // value import: the class is the DI token
import { Injectable } from "@nestjs/common";
import { Result } from "@shared/result.js";
import { Email, User } from "../../domain/user.js";
import { EmailAlreadyRegistered, type InvalidEmail } from "../../domain/user.errors.js";

export class RegisterUserCommand {
    public constructor(
        public readonly email: string,
        public readonly displayName: string,
    ) {}
}

export type RegisterUserError = InvalidEmail | EmailAlreadyRegistered;

@Injectable()
export class RegisterUserHandler {
    public constructor(private readonly em: EntityManager) {}

    public async execute(command: RegisterUserCommand): Promise<Result<string, RegisterUserError>> {
        const email = Email.parse(command.email);
        if (!email.ok) {
            return Result.err(email.error);
        }
        if ((await this.em.count(User, { email: email.value.address })) > 0) {
            return Result.err(new EmailAlreadyRegistered(email.value.address));
        }
        const user = User.register(randomUUID(), email.value, command.displayName, new Date());
        await this.em.persist(user).flush(); // flush = SaveChanges: one transaction
        return Result.ok(user.id);
    }
}
```

**`src/modules/users/features/register-user/register-user.controller.ts`**

```ts
@Controller("users")
export class RegisterUserController {
    public constructor(private readonly handler: RegisterUserHandler) {}

    @Post()
    @HttpCode(HttpStatus.CREATED)
    public async register(@Body() body: RegisterUserRequest): Promise<RegisterUserResponse> {
        const result = await this.handler.execute(new RegisterUserCommand(body.email, body.displayName));
        return new RegisterUserResponse(result.getOrThrow(ProblemDetailsException.fromAppError));
    }
}
```

**`src/modules/users/persistence/user.schema.ts`** (keeps `domain/` decorator-free)

```ts
export const UserSchema = new EntitySchema<User>({
    class: User,
    tableName: "users",
    properties: {
        id: { type: "string", primary: true },
        email: { type: "string", unique: true },
        displayName: { type: "string" },
        registeredAt: { type: "Date" },
    },
});
```

**Wiring.** Several slice controllers can share `@Controller("users")` (observed: both routes mapped).

```ts
// users.module.ts
@Module({
    controllers: [RegisterUserController, GetUserController],
    providers: [RegisterUserHandler, GetUserHandler],
})
export class UsersModule {}

// app.module.ts
@Module({
    imports: [
        MikroOrmModule.forRoot({ driver: SqliteDriver, dbName: ":memory:", entities: [UserSchema] }),
        UsersModule,
    ],
    providers: [{ provide: APP_FILTER, useClass: ProblemDetailsFilter }],
})
export class AppModule {}
```

**Filter core** (`problem-details.filter.ts`, abridged; full version in the prototype)

```ts
@Catch()
export class ProblemDetailsFilter implements ExceptionFilter {
    public constructor(private readonly adapterHost: HttpAdapterHost) {}

    public catch(exception: unknown, host: ArgumentsHost): void {
        const { httpAdapter } = this.adapterHost;
        const ctx = host.switchToHttp();
        const problem = this.toProblem(exception); // ProblemDetailsException | HttpException | 500
        const instance = httpAdapter.getRequestUrl(ctx.getRequest()) as string;
        httpAdapter.setHeader(ctx.getResponse(), "Content-Type", "application/problem+json");
        httpAdapter.reply(ctx.getResponse(), { ...problem, instance }, problem.status);
    }
}
```

**Lint addition** (to the previous note's oxlint config). Observed: it catches both a cross-slice import and `@mikro-orm/*` in `domain/`.

```jsonc
{
    "files": ["src/modules/*/features/*/**/*.ts"],
    "rules": {
        "no-restricted-imports": ["error", { "patterns": [
            { "group": ["../*/**", "!../../**"], "message": "A slice must not import another slice." },
            { "group": ["@modules/*/domain/**", "@modules/*/features/**", "@modules/*/persistence/**"],
              "message": "Other modules only via @modules/<name>/contracts/." },
        ] }],
    },
},
// and add "@mikro-orm/*" to the domain/ override's framework-free group
```

### What was observed vs. inferred

- **Observed:**
  - `tsc --noEmit` is clean with `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride`, `noImplicitReturns`, `noPropertyAccessFromIndexSignature` and `verbatimModuleSyntax`.
  - 2 unit tests and 5 e2e tests pass (register + read; 409, 400 and 404 problem+json; `ParseUUIDPipe` → problem+json; the existing app test).
  - `nest build` succeeds and emits `design:paramtypes: [EntityManager]`. `node dist/main.js` returned `400 application/problem+json` for an invalid email.
  - `oxlint --type-aware` is clean on the new code. The rules caught both planted violations.
  - Prettier check passes.
- **Inferred, not tested:**
  - Postgres behaviour.
  - Per-module entity registration with `MikroOrmModule.forFeature` + `autoLoadEntities`, which the Nest docs describe. It would let each module own its entity list.
  - The `count`-then-insert race. Two concurrent requests can both pass the check. The `unique` index then throws a constraint violation, which currently becomes a 500. It should map to 409.
  - OpenAPI (`@nestjs/swagger`) output, which should still describe the DTO return types.

---

## Open questions and uncertainties

- **Data ownership between modules:** MikroORM has one `EntityManager` for the whole app, so nothing at runtime stops module A from querying module B's entity. The guard is the import rule: querying needs B's entity class or schema, and importing those is lint-forbidden. String entity names would bypass it. This is a convention, not encapsulation (inference).
- **Validation:** the prototype validates inside the domain (`Email.parse`). Request-shape validation (`ValidationPipe` + class-validator, or a Standard Schema library) is still an open ADR. It would produce `HttpException`s, which the filter already renders.
- **`title` for built-in exceptions:** the prototype uses `exception.name`, e.g. "BadRequestException". The reason phrase would be nicer. This is cosmetic.
- **SSW's reasoning against repositories is in the Clean Architecture repo's ADR, not the VSA repo's.** The VSA repo only shows the outcome (code, glossary, arch tests).
- **Prisma tags:** `npm view prisma dist-tags` currently shows `latest: 8.0.0-rc.34`, while `@prisma/client` `latest` is 7.10.1, and Nest's Prisma chapter targets Prisma 7. Re-check before choosing Prisma.
- **Drizzle:** `@nestjs/drizzle` is 0.0.2 and the docs use `drizzle-orm@rc`. It is too early to bet on.
- **`@nestjs/cqrs` 12.1.3** (peers `@nestjs/common ^12`) gives `CommandBus`/`QueryBus`/`EventBus`, a typed `Command<TResult>`, sagas and request-scoped handlers (`content/recipes/cqrs.md`). The chapter documents no MediatR-style pipeline behaviours: a grep for interceptor, behavior and pipeline found none. Nest's own guards, pipes and interceptors already cover that at the controller. Using the bus for every request adds indirection with no gain here (opinion). SSW's VSA dropped MediatR too.
- Microsoft's exception guidance is split (section 5). The Result choice is a team convention, not a Microsoft mandate.

## Suggested ADRs (not written)

1. **Vertical slices inside each bounded-context module.** Covers `features/<use-case>/` with controller + handler + request/response, no cross-slice imports, `domain/` kept per module, and the lint rule. This amends ADR 1 of the previous note.
2. **No repository by default: slices use the ORM unit of work directly.** Lists the exceptions from section 7, where an abstract-class port is still required. This supersedes the repository parts of the previous note.
3. **ORM choice: MikroORM (`EntityManager`, `EntitySchema` mappings) vs. Prisma vs. TypeORM.** Include the per-module entity registration strategy and the migrations tool.
4. **Result pattern for expected failures.** Covers the hand-rolled `Result<T, E>`, the `AppError` hierarchy and the `ErrorKind` taxonomy, and that exceptions are reserved for bugs and infrastructure.
5. **HTTP error contract: RFC 9457 problem+json for every error** via one global filter. Covers the `type` URI scheme (`urn:problem:<code>` or real URLs), the `code` extension, and validation error shape (`errors` extension?).
6. **No `@nestjs/cqrs` for request dispatch.** Possibly adopt its `EventBus` later for cross-module events.
7. **Testing strategy:** pure unit tests for domain; slice tests against a real database (SQLite for speed vs. a containerised production engine for parity).
8. **Path alias `@shared/*`** alongside `@modules/*`.
