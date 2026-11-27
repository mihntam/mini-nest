# 08: Provision a User through the command bus

**What to build:** `POST /users` keeps its behaviour, but now runs as a CQRS command: the controller builds a `ProvisionUserCommand` wrapping the validated `payload` and sends it through the `CommandBus`, and a `@CommandHandler` provisions the User. Swagger shows the request body, from the Zod payload schema, and the 201 `{ id }` response, from a `ProvisionUserResponse` class. Follow the decisions in ticket 07 and ADR 0003.

**Blocked by:** 07

**Status:** resolved

- [x] The slice uses the command naming: `provisionUserPayloadSchema` / `ProvisionUserPayload`, and `ProvisionUserCommand extends Command<ProvisionUserResponse>` with `readonly payload`.
- [x] The handler is a `@CommandHandler(ProvisionUserCommand)` implementing `ICommandHandler`, and calls `flush()` once.
- [x] `ProvisionUserResponse` is a class with `@ApiProperty` fields and a props constructor. The handler builds it from an explicit object literal.
- [x] Swagger documents the `POST /users` body from the Zod schema and the 201 response from the class.
- [x] The existing provision-user e2e tests pass unchanged: 201, lower-cased email seen via `GET /users`, each 400 case, 409, and 201 when the email belongs only to a Deleted User.
- [x] `pnpm build`, `rtk bypass pnpm lint`, `pnpm exec tsc --noEmit` and `pnpm test:e2e` pass.

## Comments

- `provision-user.request.ts` was replaced by `provision-user.command.ts`, which holds `provisionUserPayloadSchema`, `ProvisionUserPayload` and `ProvisionUserCommand extends Command<ProvisionUserResponse>`. The controller sends the command through the `CommandBus`, and `ProvisionUserHandler` is a `@CommandHandler` that returns `new ProvisionUserResponse({ id: user.id })`. `UsersModule` is unchanged, because the handler stays in `providers`.
- Checked `/swagger-json` on `node dist/main.js`: `POST /users` shows its body from the Zod schema and a 201 that points to `ProvisionUserResponse` (`id`, uuid). The e2e tests were not changed and all 20 pass.
