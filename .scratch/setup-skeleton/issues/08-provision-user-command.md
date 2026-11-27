# 08: Provision a User through the command bus

**What to build:** `POST /users` keeps its behaviour, but now runs as a CQRS command: the controller builds a `ProvisionUserCommand` wrapping the validated `payload` and sends it through the `CommandBus`, and a `@CommandHandler` provisions the User. Swagger shows the request body, from the Zod payload schema, and the 201 `{ id }` response, from a `ProvisionUserResponse` class. Follow the decisions in ticket 07 and ADR 0003.

**Blocked by:** 07

**Status:** ready-for-agent

- [ ] The slice uses the command naming: `provisionUserPayloadSchema` / `ProvisionUserPayload`, and `ProvisionUserCommand extends Command<ProvisionUserResponse>` with `readonly payload`.
- [ ] The handler is a `@CommandHandler(ProvisionUserCommand)` implementing `ICommandHandler`, and calls `flush()` once.
- [ ] `ProvisionUserResponse` is a class with `@ApiProperty` fields and a props constructor. The handler builds it from an explicit object literal.
- [ ] Swagger documents the `POST /users` body from the Zod schema and the 201 response from the class.
- [ ] The existing provision-user e2e tests pass unchanged: 201, lower-cased email seen via `GET /users`, each 400 case, 409, and 201 when the email belongs only to a Deleted User.
- [ ] `pnpm build`, `rtk bypass pnpm lint`, `pnpm exec tsc --noEmit` and `pnpm test:e2e` pass.
