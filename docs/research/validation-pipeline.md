# Request validation: the Nest equivalent of MediatR's `ValidationBehavior`

Researched 2026-11-25. Follows `vertical-slice-and-result-pattern.md` and `mikro-orm-vsa-setup.md`. Primary sources only:

- Repos, shallow-cloned at HEAD: `LuckyPennySoftware/MediatR` (`1fad4c7`, 2026-11-12), `jasontaylordev/CleanArchitecture` (`f7f9771`), `SSWConsulting/SSW.VerticalSliceArchitecture` (`1e0cecb`), `FluentValidation/FluentValidation` (`5903fa6`), `nestjs/nest` (`9063866`, 2026-11-24), `nestjs/cqrs` (`5414e33`), `nestjs/docs.nestjs.com` (`8decee4`), `typestack/class-validator` (`2e1a5c2`), `typestack/class-transformer` (`a2734a5`), `BenLorantfy/nestjs-zod` (`aeffd9c`).
- Web: the MediatR v13.0.0 GitHub release, the NuGet registration API, fast-endpoints.com/docs/validation, the Nest v12.0.0 GitHub release, and RFC 9457.
- `npm view` / `npm search` / `npm pack`, run on 2026-11-25.

Tags: **[O]** observed in the prototype, **[S]** read in the source or docs cited, **[I]** inferred and not tested.

## Recommendation

**There is no need for a mediator. Nest 12's built-in `StandardSchemaValidationPipe`, bound globally, is the `ValidationBehavior`. Use it with Zod schemas declared per slice.**

1. **Bind it once as `APP_PIPE`, with an `exceptionFactory`.** The factory turns the issues into the existing `ProblemDetailsException`, with an RFC 9457 `errors[]` (`pointer` + `detail`). Each slice owns a `<use-case>.request.ts` that exports a Zod schema and its inferred type under the same name, and passes it with `@Body({ schema })`. **[O]**
2. **Shape and business rules are separate.** Shape (types, formats, lengths, unknown keys) is checked by the schema at the edge. The pipe *throws*, and the handler never runs. Business rules that need state or I/O (for example "email already registered") stay in the handler or domain and come back as an `Err(AppError)`. **[O]**
3. **Keep one transport-free `validate(schema, input): Promise<Result<T, RequestValidationError>>`.** Use it where Nest pipes don't run, such as BullMQ processors, cron jobs or scripts. The pipe and the helper share `RequestValidationError.fromIssues`, so the error looks the same everywhere. **[O]** (unit test)
4. **Don't build a dispatcher with a behaviour chain yet (option d).** Revisit it when two or more cross-cutting steps must run identically for HTTP and non-HTTP entry points. Logging and tracing already fit an interceptor, and the transaction is the per-request `flush()`. Don't use `@nestjs/cqrs` for this either: its buses have no hooks that can wrap or short-circuit a handler (**[S]**, section 3e).
5. **Prefer Standard Schema over `class-validator`.** `class-transformer`, which `ValidationPipe` needs for `transform`, hasn't been released since 2021-11 (**[S]** npm). Nest's own ASP.NET migration guide calls a Standard Schema library "the closer match" for FluentValidation users (**[S]**).

## Lifecycle: where validation sits

```
HTTP request
  │
  ├─ Middleware            (MikroORM RequestContext)
  ├─ Guards                (authn/authz)  ── throw ─────────────────────────────┐
  ├─ Interceptors (pre)    ┐ logging / tracing (outer behaviour)                │
  │                        │                                                    │
  │   next.handle() ───────┤ pipes run INSIDE next.handle() [S]                 │
  │     ├─ Pipes           │ ◀── StandardSchemaValidationPipe (APP_PIPE)        │
  │     │   global→ctrl→route→param   schema? no → pass through                 │
  │     │                             issues → ProblemDetailsException ─ throw ─┤
  │     └─ Controller → Handler.execute(validRequest)                           │
  │           Result.err(AppError) → controller throws ProblemDetailsException ─┤
  │           Result.ok(v)  → DTO                                               │
  ├─ Interceptors (post)   ┘                                                    │
  │                                                                             ▼
  └─ response 2xx                          Exception filters → ProblemDetailsFilter
                                           → application/problem+json (400/409/…)
```

- **Lifecycle order:** middleware → guards → interceptors (pre) → pipes (global, controller, route, param) → handler → interceptors (post) → exception filters (**[S]** `content/faq/request-lifecycle.md`, "Summary").
- **Pipes run inside the interceptor's `next.handle()`.** `RouterExecutionContext` calls the pipes in the same async function that then calls the handler (**[S]** `packages/core/router/router-execution-context.ts:213-222`). So an interceptor wraps validation plus the handler, as an outer MediatR behaviour wraps `ValidationBehaviour` (**[I]** from the source).

## MediatR → Nest mapping

| MediatR / .NET | Nest 12 equivalent here | Source |
| --- | --- | --- |
| `IPipelineBehavior<TReq,TRes>.Handle(req, next, ct)` | `NestInterceptor.intercept(ctx, next)` for around-logic, and `PipeTransform.transform(value, metadata)` for arguments | MediatR `IPipelineBehavior.cs`; Nest docs `interceptors.md`, `pipes.md` |
| `ValidationBehaviour` + `IValidator<TReq>` (FluentValidation) | Global `StandardSchemaValidationPipe` + a per-slice Zod schema passed with `@Body({ schema })` | CleanArchitecture `ValidationBehaviour.cs`; Nest `application/validation.md` |
| `cfg.AddOpenBehavior(typeof(ValidationBehaviour<,>))` | `{ provide: APP_PIPE, useFactory: createSchemaValidationPipe }` | CleanArchitecture `DependencyInjection.cs:21`; Nest `pipes.md:461-474` |
| `throw new ValidationException(failures)` → `ProblemDetailsExceptionHandler` → 400 | `exceptionFactory` → `ProblemDetailsException` → `ProblemDetailsFilter` → 400 problem+json | CleanArchitecture; prototype **[O]** |
| FastEndpoints `Validator<TRequest>` (SSW VSA, no MediatR) | The same idea: a schema file per slice, run by the framework before the handler | SSW `GetTeamRequestValidator.cs` |
| FastEndpoints `AddError` / `ThrowIfAnyErrors` (business validation) | Handler returns `Err(AppError)`, and the controller throws `ProblemDetailsException` | SSW `ExecuteMissionEndpoint.cs:34` |
| Behaviour order = registration order | Interceptors (outer) → pipes (inner) → handler, fixed by the framework | MediatR `Behaviors.md`; Nest lifecycle |
| `IMediator.Send` for non-HTTP callers | `validate(schema, input)` → `Result`, then call the handler directly | prototype **[O]** |

## 1. The .NET side

**MediatR behaviours** (**[S]** `docs/source/Behaviors.md`, `src/MediatR/IPipelineBehavior.cs`)
- A behaviour implements `Task<TResponse> Handle(TRequest request, RequestHandlerDelegate<TResponse> next, CancellationToken ct)`.
- "you'll need to await or return the invocation of the `next` delegate". Not calling `next` short-circuits the handler.
- "register the behaviors in the order you would like them to be called".
- Behaviours wrap request handlers only. They "can't be used with `INotificationHandler`".

**`ValidationBehaviour`** (**[S]** jasontaylordev `src/Application/Common/Behaviours/ValidationBehaviour.cs`)

```
ctor(IEnumerable<IValidator<TRequest>> validators)
Handle(req, next):
    if validators.any:
        results  = await all(v.ValidateAsync(req))
        failures = results.flatMap(errors)
        if failures: throw ValidationException(failures)   // → 400 via ProblemDetailsExceptionHandler
    return await next()
```

- It is registered third, after `UnhandledExceptionBehaviour` and `AuthorizationBehaviour` and before `PerformanceBehaviour` (`src/Application/DependencyInjection.cs:19-22`).
- It uses MediatR 15.0.0 and FluentValidation.DependencyInjectionExtensions 12.2.0 (`Directory.Packages.props`).

**FluentValidation's own guidance** (**[S]** `docs/aspnet.md`)
- Manual validation is "the most straightforward approach and also the easiest to see what's happening".
- ASP.NET pipeline auto-validation is "no longer recommended", because it is "not asynchronous", MVC-only and "harder to debug".
- An action filter is the async alternative.

**SSW.VerticalSliceArchitecture, without MediatR** (**[S]**)
- It uses FastEndpoints 9.0.0 (`Directory.Packages.props`). Each slice has `<UseCase>RequestValidator : Validator<TRequest>` (for example `Features/Teams/GetTeam/GetTeamRequestValidator.cs`).
- FastEndpoints discovers validators automatically ("You don't need to register your validators with the DI container"). On failure, "a 400 bad request response will be sent to the client automatically" (fast-endpoints.com/docs/validation).
- SSW renders the errors as problem details with `config.Errors.UseProblemDetails()` (`src/WebApi/Host/Extensions/FastEndpointsExt.cs:25`).
- Business errors from `ErrorOr` are pushed in with `AddError(e.Description, e.Code)` (`Features/Teams/ExecuteMission/ExecuteMissionEndpoint.cs:34`).
- So SSW also splits it as "framework validates the shape, endpoint maps business errors".

**MediatR licensing** (**[S]**)
- v13.0.0, published 2025-07-02 (NuGet registration API), says "Moving from Apache license to dual commercial/OSS license" and "Requiring license key" (GitHub release v13.0.0).
- `LICENSE.md` now offers RPL 1.5 or a commercial licence agreement.
- Enforcement is by log message only: "no degrading or disabling of features" (`docs/source/License-Key-Configuration.md`).
- This is .NET context only. It doesn't affect a Node project, but it is part of why "just port MediatR" is less attractive as a model.

## 2. Nest built-ins

### 2.1 `StandardSchemaValidationPipe` (new in Nest 12)

- **It ships in `@nestjs/common` 12.0.0, and not in 11.1.0.** I checked with `npm pack` on both versions (**[O]**).
- The v12.0.0 release notes say that parameter decorators "accept a new `schema` option, designed for Standard Schema compatible libraries", and "register the new `StandardSchemaValidationPipe` to validate against it". They also say "The decorator-based `class-validator` workflow remains fully supported, with no plan to remove it" (**[S]** GitHub release v12.0.0).
- **Source:** `packages/common/pipes/standard-schema-validation.pipe.ts` (**[S]**).
  - It reads `metadata.schema`. If there is no schema, or the argument comes from a custom decorator (unless `validateCustomDecorators` is set), it returns the value untouched.
  - It calls `schema['~standard'].validate(value, validateOptions)`.
  - On issues, it does `throw this.exceptionFactory(issues)`.
  - Otherwise it returns `result.value` (`transform` defaults to `true`), so coercions and defaults apply.
- **`schema` is accepted by** `@Body`, `@Query`, `@Param`, `@MessageBody`, `@Payload` and `createParamDecorator` decorators (**[S]** `content/application/validation.md` "Schema-based validation"; `route-params.decorator.ts`).
- **Dependencies:** `@standard-schema/spec` 1.1.0 is a direct dependency of `@nestjs/common`. `class-validator` and `class-transformer` are *optional* peers (**[S]** `packages/common/package.json`).
- **Default 400 body:** `{ statusCode, error, message: ["email: Invalid email address", …] }`, with the path prefixed as a string (**[S]** docs). It is not problem+json, and the field is not machine-readable. Hence the `exceptionFactory` below.
- **Unknown keys are the schema's job.** `z.object` strips them, and `z.strictObject` rejects them (**[S]** docs "Unknown properties"; **[O]**).

### 2.2 `ValidationPipe` + class-validator / class-transformer

| Package | Latest | Last release | Repo activity | Module format |
| --- | --- | --- | --- | --- |
| `class-validator` | 0.15.1 | 2026-02-26 | last commit 2026-02-26, "chore: publish 0.15.1" | CJS `main` + `esm5` `module`, no `exports`/`type` |
| `class-transformer` | 0.5.1 | **2021-11-22** | last commit 2025-01-17, "build: disable Dependabot updates" | same |

(**[S]** `npm view … time`; `git log -1`.)

- Nest loads both lazily with `loadPackage('class-validator', …, () => import('class-validator'))` (**[S]** `packages/common/pipes/validation.pipe.ts:155-171`). From an ESM app this works through Node's CJS interop (**[I]**: the earlier notes' prototypes didn't use it, and I didn't run it here).
- **Fit with this repo:** decorated DTO classes match the strong-OOP style. On the other hand, they rely on `emitDecoratorMetadata` and on a transformer that is effectively unmaintained. Options include `exceptionFactory(errors: ValidationError[])` and `errorFormat: 'list' | 'grouped'` (**[S]** `validation.md` table).

### 2.3 Zod / Valibot / ArkType, and `nestjs-zod`

- All three implement Standard Schema and work with the same pipe. The docs show each one (**[S]** `validation.md` "Other schema libraries"). A sample lives at `sample/35-zod-validation` (**[S]**).
- **npm (2026-11-25):** `zod` 4.6.7 (2026-10-12), `valibot` 1.5.0 (2026-09-09) and `arktype` 2.2.10 (2026-11-25) are all `"type": "module"` (**[S]**).
- **`nestjs-zod` 5.6.0** (2026-11-08) is maintained, and its repo has a commit on 2026-11-18. But its peers are `@nestjs/common ^10.0.0 || ^11.0.0` and `@nestjs/swagger … || ^11.0.0`, so **it doesn't declare Nest 12** (**[S]** `packages/nestjs-zod/package.json`). Its `ZodValidationPipe` is now redundant with the built-in pipe. Its remaining value would be `createZodDto` classes and Swagger, and Nest's OpenAPI chapter already links "Standard Schema (Zod, Valibot)" (**[S]** `validation.md` hint).
- **Choice of library:** Zod has the most docs coverage in Nest. Valibot is smaller and tree-shakable. Either works, and the pipe is library-agnostic, so this is a low-stakes ADR.

### 2.4 Shaping the 400 as problem+json

- RFC 9457 §3 defines the `errors` extension: "an array … Each member is an object containing "detail" … and "pointer"". The example uses `"pointer": "#/age"`, served as `application/problem+json` (**[S]** RFC 9457). The RFC's example uses **422**. The repo's `statusByKind` maps `validation` to **400** (ADR point).
- **Two ways to get there:**
  - **(i)** Use an `exceptionFactory` that throws `ProblemDetailsException`. The filter already passes `problem` through unchanged. This is the one I chose: the filter stays dumb.
  - **(ii)** Keep the default `BadRequestException` and let `ProblemDetailsFilter` parse `response.message: string[]`. That is fragile, because the field path is baked into the string.

```ts
// shared/validation/request-validation.error.ts
export class RequestValidationError extends AppError {
    public readonly kind = "validation";
    public readonly code = "request.invalid";
    public readonly detail = "The request is not valid.";

    public constructor(public readonly errors: readonly FieldError[]) {
        super();
    }

    public static fromIssues(this: void, issues: readonly StandardSchemaV1.Issue[]): RequestValidationError {
        return new RequestValidationError(
            issues.map((issue) => ({ pointer: toPointer(issue.path), detail: issue.message })),
        );
    }
}

// shared/http/schema-validation.pipe.ts
export function createSchemaValidationPipe(): StandardSchemaValidationPipe {
    return new StandardSchemaValidationPipe({
        exceptionFactory: (issues) => ProblemDetailsException.fromAppError(RequestValidationError.fromIssues(issues)),
    });
}

// ProblemDetailsException.fromAppError gains one line:
//     ...(error instanceof RequestValidationError && { errors: error.errors }),
```

- `toPointer` maps `issue.path` (each segment is a key or `{ key }`) to `#/a/b`, with RFC 6901 escaping (`~` → `~0`, `/` → `~1`). **[O]**

## 3. Options for a "pipeline behaviour"

| Option | Runs for | Short-circuits handler | Sees validated value | Non-HTTP | Cost | Verdict |
| --- | --- | --- | --- | --- | --- | --- |
| **(a) Global `StandardSchemaValidationPipe` (`APP_PIPE`)** | every arg with `{ schema }` (HTTP, WS, microservices) | yes (throw) | yes (it produces it) | `@Payload`/`@MessageBody` yes, BullMQ/cron no **[I]** | ~10 lines | **Use** |
| (b) Per-slice pipe `@Body(new ZodPipe(schema))` | one param | yes | yes | same as (a) | repeated per slice | Only for special cases (custom status, `transform:false`) |
| (c) Interceptor validating `ctx.getArgs()` | whole handler | yes (throw / `throwError`) | no: it runs **before** pipes, on the raw args **[S]** | no for BullMQ/cron | needs per-route schema metadata (a custom decorator + `Reflector`) | No: it re-implements (a) worse. Keep interceptors for logging and tracing |
| (d) Own dispatcher: `RequestHandler<TReq,TRes>` + behaviour chain | any caller that uses the dispatcher | yes (return `Err` or throw) | yes | **yes** (queues, cron, CLI) | ~80 lines + a DI discovery convention; adds indirection to every slice | **Later**, when ≥2 behaviours must be shared across transports |
| (e) `@nestjs/cqrs` 12.1.3 + wrapper | `CommandBus.execute` | no hook can | n/a | yes | subclass or replace `CommandBus` | No (below) |
| (f) Third-party mediator | varies | varies | varies | yes | external dependency | No (below) |

**(e) `@nestjs/cqrs` has no behaviour hook** (**[S]** `src/command-bus.ts`)
- `execute()` does `this._publisher.publish(command); return executeFn(command, context);` (lines 115-116). `QueryBus.execute` does the same.
- The only pluggable parts are `CqrsModuleOptions.{commandPublisher, queryPublisher, eventPublisher, unhandledExceptionPublisher, eventIdProvider}` (`src/interfaces/cqrs-module-options.interface.ts`).
- `ICommandPublisher.publish(command): any` is fire-and-forget. Its return value is ignored, so it can't await async validation or replace the result. Only a *synchronous* throw would abort the command (**[I]** from the code).
- `src/` has no interceptor, middleware or behaviour concept. To wrap handlers, you'd override `CommandBus.execute` in a subclass and re-provide it, which couples you to its internals. This confirms the earlier verdict.

**(f) Mediator packages on npm** (**[S]** `npm view`, 2026-11-25)

| Package | Latest | Pipeline behaviours | Nest peer | Notes |
| --- | --- | --- | --- | --- |
| `@nest-mediator/core` | 1.3.3 (2026-11-07); first release 2026-08-17 | yes ("Pipeline Behaviors — … logging, validation, caching, retry") | `@nestjs/common ^10 \|\| ^11`, so **not 12** | 5 releases, bundles event sourcing (peer `mssql`) |
| `mediatr-ts` | 2.2.0 (2025-08-01) | yes (`@pipelineBehavior()`) | none; has its own resolver / Inversify | no Nest DI integration |
| `nestjs-mediator` | 0.0.5 (2023-01-06) | not checked | — | `UNLICENSED`, stale |

None is both Nest-12-compatible and established. I didn't evaluate them further.

**(d) If we build it later: shape only** (**[I]**, not prototyped)

```ts
export abstract class RequestHandler<TReq, TRes, TErr extends AppError = AppError> {
    public abstract readonly schema: StandardSchemaV1<unknown, TReq>;
    public abstract handle(request: TReq): Promise<Result<TRes, TErr>>;
}

export abstract class Behavior {
    public abstract run<T>(handler: RequestHandler<unknown, T>, input: unknown, next: () => Promise<Result<T, AppError>>): Promise<Result<T, AppError>>;
}

// ValidationBehavior: validate(handler.schema, input) → Err short-circuits; Ok → next() with the parsed value
// Dispatcher.send(HandlerClass, input): resolves the handler via ModuleRef, folds behaviours[] (APP-level multi-provider) right-to-left
```

- The cost: controllers would call `dispatcher.send(RegisterUserHandler, body)` instead of `handler.execute(body)`. Every slice then pays one level of indirection, and the explicit constructor dependency is lost from the controller's signature.

## 4. Err vs exception, and shape vs business rules

```
                 ┌──────────── shape (schema) ────────────┐ ┌──── business rule (handler/domain) ────┐
what             types, format, length, enum, unknown keys   uniqueness, state transitions, ownership,
                                                             cross-aggregate invariants
needs I/O?       no                                          usually yes (EntityManager, ports)
where            <use-case>.request.ts, run by the pipe      handler.execute / aggregate method
HTTP edge        pipe THROWS ProblemDetailsException         handler RETURNS Err(AppError)
                 → handler never runs                        → controller throws fromAppError
non-HTTP edge    validate() RETURNS Err(RequestValidationError)  same Err(AppError)
response         400 + errors[] {pointer, detail}            409/404/400 per kind, no errors[]
```

- **Why the pipe throws.** A pipe can't hand an `Err` to the handler. Its only outputs are a value or a throw (**[S]** `standard-schema-validation.pipe.ts`). At the HTTP edge a throw is the right shape anyway: it is the same boundary where controllers already convert `Err` to `ProblemDetailsException`. So this doesn't contradict "Result for expected failures inside the app".
- **Validation-flavoured business errors** (for example "end date before start date" that needs no I/O) can go in either place. Rule of thumb: if it is a pure function of the request, put it in the schema (`.refine`/`.check`, so it appears in `errors[]`). If it needs state, put it in the handler (`Err`).
- **Domain value objects such as `Email.parse` still validate.** Domain invariants must hold for every caller, not only HTTP. The schema check can overlap with them. That is acceptable defence in depth (**[I]**).

## 5. Prototype (observed)

- **Setup:** a scratch copy of this repo at `/tmp/claude-1000/-home-mihntam-Workspace-mini-nest/b1f5741f-3003-4966-9534-d8beb5c0eb3a/scratchpad/proto-validation`, with Nest 12.4.0 from the lockfile, TypeScript 6.0.3, Vitest 4.1.12, `zod` 4.6.7, and `@standard-schema/spec` 1.1.0 as a direct dependency (it is needed for the `import type` under pnpm's strict layout).
- **What it contains:**
  - `shared/{result, app-error}.ts`
  - `shared/validation/{request-validation.error, validate}.ts`
  - `shared/http/{problem-details, problem-details.filter, schema-validation.pipe}.ts`
  - a `users/features/register-user` slice with an abstract-class `UserDirectory` in memory in place of MikroORM
  - `APP_PIPE` and `APP_FILTER` in `AppModule`, so e2e tests that build `AppModule` get them (`useGlobalPipes` in `main.ts` would not apply).
- No project files were changed.

**Slice request + controller**

```ts
// register-user.request.ts: shape only
export const RegisterUserRequest = z.strictObject({
    email: z.email().toLowerCase(),
    displayName: z.string().trim().min(1).max(50),
});
export type RegisterUserRequest = z.infer<typeof RegisterUserRequest>;

// register-user.controller.ts
@Post()
@HttpCode(HttpStatus.CREATED)
public async register(@Body({ schema: RegisterUserRequest }) body: RegisterUserRequest): Promise<{ id: string }> {
    const result = await this.handler.execute(body);
    if (!result.ok) {
        throw ProblemDetailsException.fromAppError(result.error);
    }
    return { id: result.value };
}
```

**Transport-free step** (for queue and cron entry points)

```ts
export async function validate<S extends StandardSchemaV1>(
    schema: S,
    input: unknown,
): Promise<Result<StandardSchemaV1.InferOutput<S>, RequestValidationError>> {
    const outcome = await schema["~standard"].validate(input);
    return outcome.issues ? Result.err(RequestValidationError.fromIssues(outcome.issues)) : Result.ok(outcome.value);
}
```

**Observed `node dist/main.js` response** for `{"email":"nope","displayName":"","admin":true}`:

```http
HTTP/1.1 400 Bad Request
Content-Type: application/problem+json; charset=utf-8

{"type":"urn:problem:request.invalid","title":"Your request is not valid.","status":400,
 "detail":"The request is not valid.","code":"request.invalid",
 "errors":[{"pointer":"#/email","detail":"Invalid email address"},
           {"pointer":"#/displayName","detail":"Too small: expected string to have >=1 characters"},
           {"pointer":"#/","detail":"Unrecognized key: \"admin\""}],
 "instance":"/users"}
```

**Observed:**
- **e2e (`test/register-user.e2e-spec.ts`, 4 tests + the existing one, all pass):**
  - An invalid body gives 400 problem+json with per-field `errors[]`, and a `vi.spyOn` on `RegisterUserHandler.execute` shows the handler was **not called**.
  - A valid body gives 201, and the handler receives the schema's *output* (`"Ada@Example.com"` → `"ada@example.com"`, `"  Ada  "` → `"Ada"`).
  - A duplicate email gives 409 problem+json from a handler `Err`, with no `errors[]`.
  - `GET /` (no schema) is untouched by the global pipe.
- **Unit (`src/shared/validation/validate.spec.ts`, 4 tests pass):**
  - `validate()` returns Ok with the output, or Err(`RequestValidationError`, kind `validation`) with RFC 6901 pointers (`#/profile/a~1b`).
  - `pipe.transform(value, { type: "body", schema })` rejects with `ProblemDetailsException` (`status: 400`, `errors[]`). Without a schema it resolves the raw value.
- **Build and tooling:** `tsc --noEmit`, `nest build` (the `@shared/*` alias is rewritten in `dist/`), `oxlint --type-aware` (exit 0) and `prettier --check` are all clean.

**Inferred, not tested:**
- Swagger output for `{ schema }` params.
- `@Payload({ schema })` on a microservice transport.
- That BullMQ `@Processor` and `@nestjs/schedule` handlers bypass pipes (they are not routed through Nest's enhancer pipeline).
- `class-validator` under ESM.
- Option (d).

## Uncertainties

- **Unknown-key pointer.** For Zod's `unrecognized_keys`, the issue path is empty, so the pointer becomes `#/` and the key appears only in `detail` (**[O]**). To point at `#/admin`, the factory would need Zod-specific handling (the issue carries `keys`), which leaks the library into `shared/`.
- **400 vs 422.** RFC 9457's example and Nest's own `exceptionFactory` example (`validation.md`) use 422. The repo's current `statusByKind` and the CleanArchitecture template (section 1) use 400.
- **Error messages come from the library** (the docs say "wording differs between libraries"). Localisation and a stable per-issue `code` aren't covered. Zod issues carry a `code`, but the Standard Schema `Issue` type only guarantees `message` and `path`.
- **`nestjs-zod` and `@nest-mediator/core` don't declare Nest 12 peers.** Re-check before adopting either.
- **The Standard Schema pipe is three months old** (first shipped in 12.0.0, 2026-08-27, per `npm view @nestjs/common time`). Expect its options to keep changing in minor releases.
- **`StandardSchemaV1` type import.** It needs `@standard-schema/spec` as a direct dependency, or a re-export if Nest adds one later (not checked).

## Suggested ADRs (not written)

1. **Request validation: global `StandardSchemaValidationPipe` + Zod (or Valibot) schemas per slice.** Not class-validator. Covers the `<use-case>.request.ts` convention (schema and type under the same name) and `strictObject` vs `object`.
2. **Validation error contract.** RFC 9457 `errors[]` with `pointer` (JSON Pointer) + `detail`, `type: urn:problem:request.invalid`, 400 vs 422, and whether to add a per-issue `code`. Extends ADR 5 of `vertical-slice-and-result-pattern.md`.
3. **Shape vs business-rule validation.** Schema for pure checks, handler/domain `Err(AppError)` for anything stateful. The pipe throws, and everything inside returns `Result`.
4. **Non-HTTP entry points** (queues, cron) call `validate(schema, input)` and then the handler directly. Defer a dispatcher with a behaviour chain (option d) until there are ≥2 shared behaviours. Record the trigger condition.
5. **Cross-cutting behaviours in HTTP: interceptors for logging and tracing,** and the per-request `flush()` for transactions. Not `@nestjs/cqrs` and not a third-party mediator.
