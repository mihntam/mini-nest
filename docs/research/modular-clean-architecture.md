# Modular monolith + Clean Architecture for this NestJS 12 repo

Researched 2026-11-18. Primary sources only: docs.nestjs.com (read from its source repo `nestjs/docs.nestjs.com`, HEAD `7b56f80`), `nestjs/nest` (HEAD `c62d639`), the TypeScript handbook and tsconfig reference, Microsoft Learn .NET architecture guides, `dotnet/eShop`, `dotnet-architecture/eShopOnWeb`, and the oxlint docs. "Observed" means I ran it locally against this repo's toolchain (TypeScript 6.0.3, `@nestjs/cli` 12.0.12, oxlint 1.92.0, Vitest 4) in a throwaway copy outside the repo. No project files were changed.

## Recommendation

1. **Use one Nest module per bounded context under `src/modules/<context>/`.** Inside each, use four folders: `domain/`, `application/`, `infrastructure/`, `presentation/`. Add an optional `contracts/` folder as the only part other modules may import. The module file (`<context>.module.ts`) is that context's composition root, where abstract contracts are bound to implementations. This is the Nest equivalent of the `AddScoped<IOrderRepository, OrderRepository>()` calls in eShop.
2. **Your "abstract class as DI interface" interpretation holds.** Nest's own docs now endorse it explicitly: *"Use an abstract class when one artifact should act as both the contract and the runtime token, and you prefer simpler constructor injection."* There are five caveats (section 3): import the contract as a value, not with `import type`; generic arguments are erased, so `Repository<User>` is not a distinct token; keep contracts free of constructors, state and `private` members; prefer `extends` over `implements`; and keep `typescript/consistent-type-imports` off.
3. **Enforce the dependency rule with oxlint `no-restricted-imports` in per-layer `overrides`, plus `import/no-cycle`.** Both work today. I observed them catching domain→Nest, domain→infrastructure, application→infrastructure, presentation→infrastructure and cross-module deep imports.
4. **Tighten tsconfig** with `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride`, `noImplicitReturns`, `noFallthroughCasesInSwitch`, `noPropertyAccessFromIndexSignature` and `verbatimModuleSyntax`. Drop `strictPropertyInitialization: false`. Do **not** enable `erasableSyntaxOnly`, because it bans the constructor parameter properties Nest code relies on.
5. **Add one alias, `@modules/*` → `./src/modules/*`, and always write the `.js` suffix.** `nest build` rewrites aliases in its output, and Vitest resolves them through `resolve.tsconfigPaths`. Both were observed working.
6. **Be pragmatic about the application layer.** Allow `@nestjs/common` (only `@Injectable()`) in `application/`. The alternative, wiring every use case with `useFactory`, works but adds a lot of boilerplate. The domain stays 100% framework-free.

I built the `users` example in section 6 in a scratch copy of this repo. With the strict flags above it type-checks, its unit and e2e tests pass, `nest build` works, and it lints clean under the proposed oxlint config.

## Diagrams

### Layers inside one module (dependency rule)

Arrows show allowed imports. Every dependency points inward, toward `domain/`.

```
                 ┌──────────────────────────────────────┐
                 │  users.module.ts  (composition root) │
                 │  binds: UserRepository → InMemory…   │
                 │         IdGenerator   → UuidId…      │
                 └──┬───────────┬──────────────┬────────┘
                    │ wires     │ wires        │ wires
                    ▼           ▼              ▼
┌────────────────┐     ┌─────────────────┐     ┌─────────────────────┐
│ presentation/  │────▶│  application/   │◀────│  infrastructure/    │
│ controller,    │     │  use cases,     │     │  InMemoryUserRepo,  │
│ request DTOs,  │     │  ports          │     │  UuidIdGenerator    │
│ error mapping  │     │  (IdGenerator)  │     │  (adapters)         │
└───────┬────────┘     └────────┬────────┘     └──────────┬──────────┘
        │                       │                         │
        │                       ▼                         │
        │              ┌─────────────────┐                │
        └─────────────▶│    domain/      │◀───────────────┘
                       │ User, UserId,   │
                       │ Email,          │
                       │ UserRepository  │  ← no @nestjs imports
                       │ (abstract)      │
                       └─────────────────┘

✗ forbidden (lint fails): domain → anything outside domain/, domain → @nestjs
                          application → infrastructure
                          presentation → infrastructure
```

### Modules (bounded contexts) in one process

```
                    ┌──────────────────────────────┐
                    │          AppModule           │
                    │ imports contexts + shared    │
                    │ infra; no business providers │
                    └───┬───────────┬──────────────┘
                        │ imports   │ imports
                        ▼           ▼
┌─────────────────────────┐     ┌─────────────────────────┐
│ UsersModule             │     │ OrdersModule (future)   │
│ ┌─────────────────────┐ │     │                         │
│ │ contracts/  (public)│◀┼─────┼─ imports UsersModule,   │
│ └─────────────────────┘ │     │  injects only the       │
│ domain/ application/    │     │  abstract port it       │
│ infrastructure/         │     │  exports                │
│ presentation/ (private) │     │                         │
└─────────────────────────┘     └─────────────────────────┘
          ▲                                 ▲
          └──── shared/ (small, framework-free base types) ────┘

Cross-module imports: @modules/<name>/contracts/... only.
No barrels, no forwardRef cycles, no @Global() context modules.
```

### Abstract class as the DI token (the .NET `IFoo` equivalent)

```
 .NET                                       NestJS
 ────                                       ──────
 interface IUserRepository                  abstract class UserRepository
 class EfUserRepository                     class InMemoryUserRepository
   : IUserRepository                          extends UserRepository
 services.AddScoped<IUserRepository,        { provide: UserRepository,
   EfUserRepository>()                        useClass: InMemoryUserRepository }
 ctor(IUserRepository repo)                 constructor(private readonly repo: UserRepository)
                                            (no @Inject(): the class exists at runtime,
                                             so the type is also the token)

 Runtime:  emitDecoratorMetadata → design:paramtypes = [UserRepository]
           → Nest looks up the token UserRepository → creates InMemoryUserRepository
           (with `import type`, the recorded type is Function → resolution fails)
```

---

## 1. The .NET reference structure

### Layers and what goes in each

| Layer (eShopOnWeb name) | Contents | Source |
|---|---|---|
| Application Core (Domain + application services) | "Entities, Aggregates, Interfaces, Domain Services, Specifications, Custom Exceptions and Guard Clauses, Domain Events and Handlers". The interfaces include "abstractions for operations that will be performed using Infrastructure" | [Common web application architectures](https://learn.microsoft.com/en-us/dotnet/architecture/modern-web-apps-azure/common-web-application-architectures), "Application Core types" |
| Infrastructure | "EF Core types (`DbContext`, `Migration`)", "Data access implementation types (Repositories)", "Infrastructure-specific services". These "should implement interfaces defined in the Application Core" | same page, "Infrastructure" |
| UI / API | Controllers, filters, middleware, ViewModels, Startup. It must interact with infrastructure "strictly through interfaces defined in Application Core. No direct instantiation of or static calls to the Infrastructure layer types" | same page, "UI Layer" |

eShop's DDD service (Ordering) splits this into Domain / Application / Infrastructure. Its application layer *lives inside the API project*: "Application layer is Ordering.API, Domain layer is Ordering.Domain and the Infrastructure layer is Ordering.Infrastructure" ([Designing a DDD-oriented microservice](https://learn.microsoft.com/en-us/dotnet/architecture/microservices/microservice-ddd-cqrs-patterns/ddd-oriented-microservice)). The repo matches: `src/Ordering.API/Application/{Commands,Queries,DomainEventHandlers,IntegrationEvents,Validations,Behaviors,Models}` (GitHub API listing of `dotnet/eShop`).

So "Presentation" and "Application" are separate *folders* in Microsoft's reference, not separate projects. Keeping them as separate folders in Nest is faithful to it.

### Dependency direction

- "Infrastructure and implementation details depend on the Application Core … by defining abstractions, or interfaces, in the Application Core, which are then implemented by types defined in the Infrastructure layer." "The Application Core has no dependencies on other application layers." (Common web application architectures, "Clean architecture")
- "The domain model layer should not take a dependency on any other layer (the domain model classes should be … POCO)". Also: "Application layer depends on Domain and Infrastructure, and Infrastructure depends on Domain, but Domain doesn't depend on any layer." (DDD-oriented microservice, Figure 7-7 caption)
- The project references confirm it ([`dotnet/eShop`](https://github.com/dotnet/eShop) `main`, `.csproj` files):
  - `Ordering.Domain` → no project references. Its only package is MediatR.
  - `Ordering.Infrastructure` → `Ordering.Domain` (plus `IntegrationEventLogEF`).
  - `Ordering.API` → `Ordering.Domain`, `Ordering.Infrastructure`, `EventBusRabbitMQ`, `eShop.ServiceDefaults`.
  - eShopOnWeb: `Infrastructure` → `ApplicationCore`. `Web` and `PublicApi` → `ApplicationCore` + `Infrastructure` ([`dotnet-architecture/eShopOnWeb`](https://github.com/dotnet-architecture/eShopOnWeb); the repo is **archived**).

### Where DI registration lives

- "The `Startup` class or *Program.cs* file is responsible … for wiring up implementation types to interfaces. The place where this logic is performed is known as the app's *composition root*." The UI project references Infrastructure only for that purpose: "developers should limit actual references to types in the Infrastructure project to the app's composition root." (Common web application architectures, "UI Layer" and the note after it)
- eShop: `src/Ordering.API/Extensions/Extensions.cs` contains `services.AddScoped<IOrderRepository, OrderRepository>()`, `IBuyerRepository`, `IOrderQueries` and `AddDbContext<OrderingContext>`.
- eShopOnWeb: `src/Web/Configuration/ConfigureCoreServices.cs` contains `AddScoped(typeof(IRepository<>), typeof(EfRepository<>))`, `AddScoped<IBasketService, BasketService>()`, and similar.
- Repository contracts sit in the domain, next to the aggregate. Examples are `Ordering.Domain/AggregatesModel/OrderAggregate/IOrderRepository.cs`, and the guidance "define one repository per aggregate" ([Designing the infrastructure persistence layer](https://learn.microsoft.com/en-us/dotnet/architecture/microservices/microservice-ddd-cqrs-patterns/infrastructure-persistence-layer-design)). The same page says repositories "shouldn't be mandatory".

### Bounded contexts and the "modular monolith"

- In eShop, "each Bounded Context correlates to a microservice" (DDD-oriented microservice). Contexts are separate deployables that talk through an event bus (`EventBus`, `EventBusRabbitMQ` projects). Only Ordering uses the full Domain/Infrastructure split. `Catalog.API` and `Basket.API` are single projects. The guide says CRUD-ish services "can be managed with simpler approaches".
- eShopOnWeb is a *single-context* Clean Architecture monolith.
- **Uncertainty:** Microsoft has **no** modular-monolith reference app or architecture-guide chapter. A Learn search turns up only an "On .NET Live" episode and a Q&A thread. "Modular monolith" here is therefore a synthesis: eShop's *per-context boundaries*, each laid out like eShopOnWeb/Ordering, running in *one process*. Cross-module calls are in-process calls through published contracts, not an event bus.

---

## 2. Mapping onto NestJS

| .NET concept | NestJS equivalent | Source |
|---|---|---|
| Bounded context / service | A **feature module**, `@Module()` per context | "Group closely related controllers and services into one module" ([Modules › Feature modules](https://docs.nestjs.com/modules)) |
| Assembly boundary (`internal`) | Module **encapsulation**: "A module encapsulates its providers by default: you can inject only providers that are part of the current module or that are explicitly exported by an imported module. A module's exported providers form its public interface, or API." | Modules (intro) |
| `ProjectReference` | `imports: [OtherModule]`. Only that module's `exports` become visible | Modules › Shared modules / re-exporting |
| `IFoo` interface | `abstract class Foo` used as the token (section 3) | [Custom providers › Interfaces and abstract classes](https://docs.nestjs.com/fundamentals/custom-providers) |
| `services.AddScoped<IFoo, Foo>()` | `{ provide: Foo, useClass: FooImpl }` in the module's `providers` | Custom providers › Class providers: `useClass` |
| Composition root (`Program.cs`) | Each `<context>.module.ts`, plus `AppModule` importing the context modules | Modules › Root module |
| Shared kernel / cross-cutting infra | A module that exports providers, or `@Global()` used sparingly | Modules › Global modules |

The details that matter:

- **Exports are checked at boot.** `Module.validateExportedProvider` throws `UnknownExportException` if you export a token that is neither a provider of the module nor an imported module (`packages/core/injector/module.ts`). You export a custom provider "using either its token or the full provider object" (Custom providers › Export custom provider).
- **Global vs. feature modules.** "Making everything global is not a recommended design practice … the `imports` array makes a module's API available to other modules in a controlled, explicit way … avoids unnecessary coupling between unrelated parts of the application." Register global modules "only once, typically in the root or core module" (Modules › Global modules). Recommendation: make only true cross-cutting infrastructure global (config, the DB client). Never make a bounded-context module global.
- **Circular dependencies.** "Avoid circular dependencies where possible, but you can't always do so." The fixes are `forwardRef()` on both sides or `ModuleRef`. "The order of instantiation is indeterminate." The docs also warn about barrels: "Avoid barrel files for module and provider classes … don't use a barrel file to import files within the same directory." ([Circular dependency](https://docs.nestjs.com/fundamentals/circular-dependency)). For this architecture, a module cycle between contexts is a design smell. Treat `forwardRef` as a last resort, and break the cycle by moving the shared contract into `contracts/` or by using events. Do not add `index.ts` barrels.
- **Module classes cannot be injected** ("due to circular dependencies", Modules › Dependency injection).
- **Keeping the domain framework-free.** Nest needs no decorator on domain types: entities, value objects and repository contracts are plain classes. A class only gets `design:paramtypes` if it has a decorator ("TypeScript includes experimental support for emitting certain types of metadata for declarations that have decorators", [TS handbook › Decorators › Metadata](https://www.typescriptlang.org/docs/handbook/decorators.html)). So any class Nest must *construct* needs `@Injectable()`, or it must be registered with `useFactory` + `inject`. Domain classes are never constructed by Nest, so they need neither. The lint rule in section 4 enforces this.
- **Cross-module communication (design choice, not from Nest docs).** Module A exposes an abstract "port" in `src/modules/a/contracts/` and binds and exports it in `AModule`. Module B imports `AModule` and injects the abstract class. This keeps B from touching A's domain or infrastructure. For asynchronous, decoupled flows, `@nestjs/cqrs` (12.1.3, peers `@nestjs/common ^12`) and `@nestjs/event-emitter` (12.0.3) exist. **Not evaluated here.**

---

## 3. Abstract class vs. interface + token

### What Nest's docs say (verbatim, Custom providers › "Interfaces and abstract classes")

> "TypeScript types and interfaces are erased during compilation, so Nest can't reference them at runtime. An interface can describe the shape of a dependency, but it can't serve as a DI token by itself."
>
> "Abstract classes, unlike interfaces, exist at runtime. You can use an abstract class as both the TypeScript contract and the DI token" … "With an abstract class token, constructor-based injection uses the abstract class type directly and doesn't require `@Inject()`."
>
> "Use string or `Symbol` tokens when the runtime DI token should be decoupled from a class. `Symbol` tokens are especially useful for libraries and larger applications … Use an abstract class when one artifact should act as both the contract and the runtime token, and you prefer simpler constructor injection."

The same chapter: "The standard constructor-based injection pattern **requires** the dependency to be declared with a class name". Non-class tokens need `@Inject(token)`.

### Runtime mechanism

Nest reads `Reflect.getMetadata("design:paramtypes", type)` (`PARAMTYPES_METADATA = 'design:paramtypes'` in `packages/common/constants.ts`). It overlays any `@Inject()` tokens on top (`self:paramtypes`, `Injector.reflectConstructorParams` in `packages/core/injector/injector.ts`). What TypeScript records for each constructor parameter style (observed, `tsc` 6.0.3, this repo's tsconfig):

| Constructor parameter | Emitted `design:paramtypes` | Nest result |
|---|---|---|
| `foo: Foo` (abstract class, value import) | `[Foo]` | Resolves `{ provide: Foo, useClass: … }` with no `@Inject` |
| `@Inject(FOO) foo: IFoo` (interface) | `[Object]`, with the token supplied by `@Inject` | Resolves only because of `@Inject(FOO)` |
| `foo: FooAlias` (type alias, no `@Inject`) | `[Object]` | Fails: "Nest can't resolve dependencies of the UsesAlias (?)" |
| `foo: Foo` where `Foo` came from `import type` | `[Function]` | Fails: "…the argument Function at index [0] is available…" |
| `a: Repository<A>, b: Repository<B>` | `[Repository, Repository]` | Both get the *same* provider. Generics are erased |

### Verdict on the interpretation

**It holds**, and Nest documents it as a first-class option. Caveats:

1. **Import the contract as a value.** `import type { UserRepository }`, or an auto-fix that adds `type`, silently turns the token into `Function`. `verbatimModuleSyntax` is fine here because an abstract class is a value and a plain import is kept (observed).
2. **Turn off oxlint `typescript/consistent-type-imports`.** Its docs say `prefer: "type-imports"` exempts imports "referenced by decorator metadata" ([rule page](https://oxc.rs/docs/guide/usage/linter/rules/typescript/consistent-type-imports.html)). **Observed:** oxlint 1.92.0 still flagged plain imports used only in decorated constructors (parameter properties, plain params, and `@Controller` classes alike), even with `emitDecoratorMetadata` in tsconfig. Its fix would break DI. Leave it off (the current `.oxlintrc.json` doesn't enable it). **Uncertain** whether this is an oxlint bug or a missing setting.
3. **One token per abstract class, not per generic instantiation.** If you want a generic base, make a concrete abstract subclass per aggregate: `abstract class UserRepository extends Repository<User>`. This also matches Microsoft's "one repository per aggregate".
4. **Keep contracts "interface-like".** Use only `public abstract` members, with no constructor, fields or `private`/`protected` members. Two reasons:
   - TypeScript compares classes structurally ("In most cases, classes in TypeScript are compared structurally", [Handbook › Classes](https://www.typescriptlang.org/docs/handbook/2/classes.html)), so object-literal fakes typed `satisfies UserRepository` work in tests. Private members would block that.
   - A constructor would force every adapter to call `super(...)`.
5. **`implements` vs. `extends`.**
   - `implements` "is only a check that the class can be treated as the interface type. It doesn't change the type of the class" (Handbook › Classes › Cautions). The adapter is **not** `instanceof` the contract (observed: `false`). It cannot use `override`, and it inherits nothing.
   - `extends` makes the adapter a real subclass (`instanceof` true). It lets you write `public override …` under `noImplicitOverride`, and it gives "Did you mean to extend?" errors when a member is missing. Note: TypeScript does not *require* `override` on implementations of abstract members (observed). It's optional but allowed.
   - The cost: it uses up the class's single base slot.
   - The Nest docs example uses `implements`. **Recommendation: `extends`**. A slot conflict is rare for adapters. If one appears, fall back to `implements`.
6. **When a Symbol token is still right:** for non-class values (config objects, connection handles via `useValue`/`useFactory`) and for libraries shared across apps, per the docs quote above.

---

## 4. Strict typing settings

### tsconfig

`strict` turns on alwaysStrict, strictNullChecks, strictBindCallApply, strictBuiltinIteratorReturn, strictFunctionTypes, strictPropertyInitialization, noImplicitAny, noImplicitThis and useUnknownInCatchVariables ([tsconfig › strict](https://www.typescriptlang.org/tsconfig/#strict)). Not covered by `strict`, but recommended (definitions from the same reference):

| Flag | Why here |
|---|---|
| `noUncheckedIndexedAccess` | "add `undefined` to any un-declared field in the type". This makes `Map`/array/record lookups honest |
| `exactOptionalPropertyTypes` | Optional props can't be explicitly `undefined`. Useful in DTOs and commands |
| `noImplicitOverride` | "functions which override include the keyword `override`". Pairs with `extends` adapters |
| `noImplicitReturns`, `noFallthroughCasesInSwitch` | Exhaustive control flow in domain logic |
| `noPropertyAccessFromIndexSignature` | Forces `process.env["PORT"]` (one-line change in `main.ts`) |
| `verbatimModuleSyntax` | Predictable import elision under ESM. Compatible with abstract-class tokens (observed) |
| remove `strictPropertyInitialization: false` | Re-enables a `strict` check. DTO classes then need `!` (definite assignment) or constructors |

Do **not** enable `erasableSyntaxOnly`. It rejects `constructor(private readonly x: X)` with TS1294 (observed), and that is the idiomatic Nest injection style.

All of the above passed on the example module (observed). **Unverified** on TS 7. See `docs/research/nestjs-typescript-7.md` for why the CLI stays on TS 6.

### oxlint (1.92.0)

Every rule below was probed with `oxlint -c <cfg>`. Unknown rules fail with "Rule '…' not found". **Supported:** `eslint/no-restricted-imports` (also exposed as `typescript/no-restricted-imports`), `import/no-cycle`, `import/no-relative-parent-imports`, `import/no-default-export`, `typescript/no-unsafe-{argument,assignment,call,member-access,return}`, `typescript/no-unsafe-type-assertion`, `typescript/no-misused-promises`, `typescript/switch-exhaustiveness-check`, `typescript/strict-boolean-expressions`, `typescript/no-unnecessary-condition`, `typescript/explicit-function-return-type`, `typescript/explicit-module-boundary-types`, `typescript/explicit-member-accessibility`, `typescript/parameter-properties`, `typescript/prefer-readonly`, `typescript/only-throw-error`, `typescript/return-await`, `typescript/no-deprecated`, `typescript/no-extraneous-class`, `typescript/consistent-type-definitions`. **Not supported:** `import/no-restricted-paths` and `no-restricted-syntax`, so layering has to be done with `no-restricted-imports` + `overrides`.

Config facts (from the [oxlint config docs](https://oxc.rs/docs/guide/usage/linter/config.html)): "Use `overrides` to apply different configuration to different files", and "Setting `plugins` overwrites the default plugin set, so the array should include everything you want enabled".

**Observed gotchas:**
- When two overrides match a file and both set `no-restricted-imports`, the later one *replaces* the earlier one rather than merging. Each layer override must therefore repeat the cross-module patterns.
- The glob `"../../*"` did not match `../../users/domain/email.js`, but `"../../**"` did.
- Spec files that sit next to the code need an override at the end that turns the restriction off.
- `typescript/no-extraneous-class` would flag empty `@Module()` classes. Leave it off.

Proposed `.oxlintrc.json` (it lints clean on the example; violations were caught as intended). Only one layer is shown in full. The others follow the same shape:

```jsonc
{
    "$schema": "./node_modules/oxlint/configuration_schema.json",
    "plugins": ["typescript", "unicorn", "oxc", "import"],
    "env": { "node": true },
    "rules": {
        "typescript/no-floating-promises": "error",
        "typescript/no-misused-promises": "error",
        "typescript/no-explicit-any": "error",
        "typescript/no-unsafe-argument": "error",
        "typescript/no-unsafe-assignment": "error",
        "typescript/no-unsafe-call": "error",
        "typescript/no-unsafe-member-access": "error",
        "typescript/no-unsafe-return": "error",
        "typescript/switch-exhaustiveness-check": "error",
        "typescript/only-throw-error": "error",
        "typescript/explicit-function-return-type": "warn",
        "typescript/explicit-member-accessibility": "warn",
        "typescript/consistent-type-imports": "off", // breaks DI tokens, see section 3
        "import/no-cycle": "error",
    },
    "overrides": [
        {
            "files": ["src/modules/*/domain/**/*.ts"],
            "rules": {
                "no-restricted-imports": ["error", { "patterns": [
                    { "group": ["@nestjs/*", "express", "@prisma/*"], "message": "Domain stays framework-free." },
                    { "group": ["../application/**", "../infrastructure/**", "../presentation/**", "@modules/**"],
                      "message": "Domain depends on nothing outside itself." },
                    // repeated in every layer override (overrides replace, not merge):
                    { "group": ["@modules/*/domain/**", "@modules/*/application/**",
                                "@modules/*/infrastructure/**", "@modules/*/presentation/**"],
                      "message": "Reach another module only through @modules/<name>/contracts/." },
                    { "group": ["../../**"], "message": "Do not climb out of the module." },
                ] }],
            },
        },
        // application/: forbid ../infrastructure/**, ../presentation/**, and ["@nestjs/*", "!@nestjs/common"]
        // infrastructure/: forbid ../presentation/**
        // presentation/: forbid ../infrastructure/**
        // contracts/: forbid ../infrastructure/**, ../presentation/**, @nestjs/*
        {
            "files": ["**/*.spec.ts", "**/*.e2e-spec.ts"],
            "rules": {
                "no-restricted-imports": "off",
                "typescript/no-unsafe-argument": "off", // supertest's getHttpServer() is `any`
                "typescript/explicit-function-return-type": "off",
            },
        },
    ],
}
```

---

## 5. ESM / nodenext implications

- **Aliases need the `.js` suffix too.** Under `moduleResolution: nodenext`, `@modules/users/domain/user.repository` without an extension fails with TS2307. With `.js` it resolves (observed).
- **`tsc` does not rewrite aliases:** "this feature does not change how import paths are emitted by `tsc`, so `paths` should only be used to inform TypeScript that another tool has this mapping" ([tsconfig › paths](https://www.typescriptlang.org/tsconfig/#paths)).
- **`nest build` does rewrite them.** `@nestjs/cli` applies `tsconfigPathsBeforeHookFactory` (`lib/compiler/hooks/tsconfig-paths.hook.js`, used by `compiler.js` and `watch-compiler.js`) to import/export declarations, dynamic `import()` and declaration `import("…")` types. Observed: `import … from "@modules/users/domain/user.repository.js"` was emitted as `"./modules/users/domain/user.repository.js"` and ran under Node. So `pnpm start:prod` (`node dist/main`) works. Plain `tsc` output would not.
- **Vitest:** `resolve.tsconfigPaths: true` (already in both configs) makes "`paths` option in `tsconfig.json` … be used to resolve imports". It only applies to files matched by the tsconfig's `files`/`include` ([Vite shared options](https://vite.dev/config/shared-options)). The root `tsconfig.json` has no `include`, so it covers everything. Observed: `test/users.e2e-spec.ts` importing via `@modules/...` passed.
- **Decorator metadata under Vitest:** DI resolved `RegisterUserUseCase(UserRepository, IdGenerator)` in tests without `@Inject` (observed). So Vitest 4/Vite 8's transform emits `design:paramtypes` for this tsconfig. **Not checked:** which Vite option drives this.
- **Alternative, not adopted:** Node's native `package.json` `"imports"` (`#modules/*`) would need no rewriting at all. It wasn't evaluated against nest-cli or Vitest here.

---

## 6. Proposed layout and example module

```
src/
├── main.ts
├── app.module.ts                  # imports context modules + shared infra; no business providers
├── shared/                        # shared kernel: tiny, framework-free base types (e.g. DomainError)
└── modules/
    └── users/
        ├── users.module.ts        # composition root of the context
        ├── contracts/             # the ONLY folder other modules may import (abstract ports, DTO types)
        ├── domain/                # entities, value objects, domain errors, repository contracts. No @nestjs
        │   ├── user.ts
        │   ├── user-id.ts
        │   ├── email.ts
        │   └── user.repository.ts
        ├── application/           # use cases, commands, application ports (IdGenerator). @nestjs/common only
        │   ├── id-generator.ts
        │   ├── register-user.use-case.ts
        │   └── register-user.use-case.spec.ts
        ├── infrastructure/        # adapters: persistence, clocks, ids, external APIs
        │   ├── in-memory-user.repository.ts
        │   └── uuid-id-generator.ts
        └── presentation/          # controllers, request/response DTOs, HTTP error mapping
            ├── users.controller.ts
            └── register-user.request.ts
test/
└── users.e2e-spec.ts
```

`tsconfig.json` addition: `"paths": { "@modules/*": ["./src/modules/*"] }`. Inside a module, imports are relative. Between modules, use `@modules/<name>/contracts/...` only.

**Domain: contract (abstract class = type + token).** The value objects `UserId`/`Email` and the `User` aggregate are plain classes with private constructors and static factories.

```ts
// src/modules/users/domain/user.repository.ts
import type { Email } from "./email.js";
import type { User } from "./user.js";
import type { UserId } from "./user-id.js";

export abstract class UserRepository {
    public abstract findById(id: UserId): Promise<User | null>;
    public abstract findByEmail(email: Email): Promise<User | null>;
    public abstract save(user: User): Promise<void>;
}
```

(`import type` is correct *here*: these types only appear in method signatures, never in a decorated constructor.)

**Infrastructure: implementation.**

```ts
// src/modules/users/infrastructure/in-memory-user.repository.ts
import { Injectable } from "@nestjs/common";
import type { Email } from "../domain/email.js";
import type { User } from "../domain/user.js";
import type { UserId } from "../domain/user-id.js";
import { UserRepository } from "../domain/user.repository.js";

@Injectable()
export class InMemoryUserRepository extends UserRepository {
    private readonly rows = new Map<string, User>();

    public override async findById(id: UserId): Promise<User | null> {
        return this.rows.get(id.value) ?? null;
    }

    public override async findByEmail(email: Email): Promise<User | null> {
        for (const user of this.rows.values()) {
            if (user.email.value === email.value) {
                return user;
            }
        }
        return null;
    }

    public override async save(user: User): Promise<void> {
        this.rows.set(user.id.value, user);
    }
}
```

A real `PrismaUserRepository` or similar would sit next to it and map rows to `User.restore(...)`. **No ORM was chosen or evaluated.** That is an ADR candidate.

**Application: use case.**

```ts
// src/modules/users/application/register-user.use-case.ts
import { Injectable } from "@nestjs/common";
import { Email } from "../domain/email.js";
import { User } from "../domain/user.js";
import { UserId } from "../domain/user-id.js";
import { UserRepository } from "../domain/user.repository.js"; // value import: it is the DI token
import { IdGenerator } from "./id-generator.js"; // `export abstract class IdGenerator { public abstract next(): string; }`

export class RegisterUserCommand {
    public constructor(
        public readonly email: string,
        public readonly displayName: string,
    ) {}
}

export class EmailAlreadyRegisteredError extends Error {
    public override readonly name = "EmailAlreadyRegisteredError";
}

@Injectable()
export class RegisterUserUseCase {
    public constructor(
        private readonly users: UserRepository,
        private readonly ids: IdGenerator,
    ) {}

    public async execute(command: RegisterUserCommand): Promise<UserId> {
        const email = Email.create(command.email);
        if ((await this.users.findByEmail(email)) !== null) {
            throw new EmailAlreadyRegisteredError(email.value);
        }
        const user = User.register(UserId.create(this.ids.next()), email, command.displayName);
        await this.users.save(user);
        return user.id;
    }
}
```

**Presentation: controller (maps application errors to HTTP).**

```ts
// src/modules/users/presentation/users.controller.ts
import { Body, ConflictException, Controller, HttpCode, Post } from "@nestjs/common";
import {
    EmailAlreadyRegisteredError,
    RegisterUserCommand,
    RegisterUserUseCase,
} from "../application/register-user.use-case.js";
import { RegisterUserRequest } from "./register-user.request.js";

@Controller("users")
export class UsersController {
    public constructor(private readonly registerUser: RegisterUserUseCase) {}

    @Post()
    @HttpCode(201)
    public async register(@Body() body: RegisterUserRequest): Promise<{ id: string }> {
        try {
            const id = await this.registerUser.execute(new RegisterUserCommand(body.email, body.displayName));
            return { id: id.value };
        } catch (error) {
            if (error instanceof EmailAlreadyRegisteredError) {
                throw new ConflictException(error.message);
            }
            throw error;
        }
    }
}
```

Request validation (`ValidationPipe` + class-validator, or a schema library) is **not covered** here and is an ADR candidate.

**Module wiring (composition root).**

```ts
// src/modules/users/users.module.ts
import { Module } from "@nestjs/common";
import { IdGenerator } from "./application/id-generator.js";
import { RegisterUserUseCase } from "./application/register-user.use-case.js";
import { UserRepository } from "./domain/user.repository.js";
import { InMemoryUserRepository } from "./infrastructure/in-memory-user.repository.js";
import { UuidIdGenerator } from "./infrastructure/uuid-id-generator.js";
import { UsersController } from "./presentation/users.controller.js";

@Module({
    controllers: [UsersController],
    providers: [
        RegisterUserUseCase,
        { provide: UserRepository, useClass: InMemoryUserRepository },
        { provide: IdGenerator, useClass: UuidIdGenerator },
    ],
    exports: [], // export only contracts/ ports other contexts are meant to use
})
export class UsersModule {}
```

```ts
// src/app.module.ts
import { Module } from "@nestjs/common";
import { UsersModule } from "@modules/users/users.module.js";

@Module({ imports: [UsersModule] })
export class AppModule {}
```

**Option if the application layer must be 100% framework-free:** drop `@Injectable()` from the use case and register it with `{ provide: RegisterUserUseCase, useFactory: (u: UserRepository, i: IdGenerator) => new RegisterUserUseCase(u, i), inject: [UserRepository, IdGenerator] }`. This works because `useFactory` doesn't need `design:paramtypes` ([Custom providers › Factory providers](https://docs.nestjs.com/fundamentals/custom-providers)). It costs one factory per use case.

---

## 7. Testing per layer

Per the Nest testing docs ([Testing](https://docs.nestjs.com/fundamentals/testing)): `Test.createTestingModule()` "takes a module metadata object … and returns a `TestingModuleBuilder`". `compile()` is async. `get()` retrieves static instances. `overrideProvider(...).useValue/useClass/useFactory` replaces providers. `useMocker()` auto-mocks missing dependencies. Newly generated projects "use Vitest by default". Microsoft's equivalent split: unit-test the core in isolation, and integration-test infrastructure against real dependencies (Common web application architectures, Figures 5-10/5-11).

| Layer | Approach | Nest testing module? |
|---|---|---|
| domain | Plain Vitest, `new`/static factories, no mocks. Test invariants, for example "`Email.create` rejects bad input" | No |
| application | Instantiate the use case with fakes: `new RegisterUserUseCase(new InMemoryUserRepository(), new FixedIdGenerator())`. Optionally also compile `{ providers: [RegisterUserUseCase, { provide: UserRepository, useClass: … }] }` to check the DI wiring. Fakes can be `class Fixed extends IdGenerator` or `{ next: () => "x" } satisfies IdGenerator` | Optional |
| infrastructure | Integration tests against the real backing service (DB container), run as a contract test suite shared with the in-memory fake so both obey the same `UserRepository` contract | Optional |
| presentation / module | E2E: `Test.createTestingModule({ imports: [AppModule] }).overrideProvider(IdGenerator).useValue(...)`, then `createNestApplication()` + supertest (existing `test/` pattern) | Yes |

Both styles ran green in the prototype (observed). Example override with an abstract-class token:

```ts
const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(IdGenerator)
    .useValue({ next: () => "fixed-id" } satisfies IdGenerator)
    .compile();
```

Note: the `**/*.spec.ts` lint override is needed because a co-located `application/*.spec.ts` importing `../infrastructure/` fakes would otherwise trip the layer rule.

---

## Open questions and uncertainties

- Microsoft has no modular-monolith reference. The cross-module rules (contracts folder, no deep imports, in-process calls) are a synthesis, not a Microsoft prescription.
- oxlint `consistent-type-imports` vs. decorator metadata: the docs and observed behaviour disagree. Recheck on oxlint upgrades.
- Override "replace, not merge" for the same rule key was observed, not documented on the config page.
- Persistence library, validation library, transactions/unit of work across repositories, and CQRS/events were out of scope.
- The TS 7 behaviour of these flags is unverified (see the companion note).

## Suggested ADRs (not written)

Under `docs/adr/`, following `docs/agents/domain.md`. If contexts multiply, consider a `GLOSSARY-MAP.md` with a per-context `src/modules/<ctx>/GLOSSARY.md`, which that doc already supports.

1. **Modular monolith with one Nest module per bounded context, layered internally** (domain/application/infrastructure/presentation + contracts).
2. **Abstract classes as DI contracts and tokens**, with Symbol tokens only for non-class values. Covers value imports, no generics as tokens, `extends` over `implements`, and keeping `consistent-type-imports` off.
3. **Dependency rule enforced by oxlint** (`no-restricted-imports` overrides + `import/no-cycle`), and what is allowed in `application/` (`@nestjs/common` only, or nothing).
4. **Cross-module communication**: exported contracts vs. in-process events (`@nestjs/cqrs` / event emitter), and banning `forwardRef` between contexts.
5. **Strict compiler profile**: the extra tsconfig flags, re-enabling `strictPropertyInitialization`, and rejecting `erasableSyntaxOnly`.
6. **Path alias strategy**: `@modules/*` via tsconfig `paths` + nest-cli rewriting vs. Node `#imports`.
7. **Persistence technology and repository pattern**: whether to use repositories at all (Microsoft: "Repositories shouldn't be mandatory") and which ORM.
8. **Testing strategy per layer**, including shared contract tests for repository implementations.
