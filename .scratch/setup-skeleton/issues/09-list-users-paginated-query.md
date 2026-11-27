# 09: List Users through the query bus, paginated

**What to build:** `GET /users` keeps its behaviour, but now runs as a read-only CQRS query: the controller builds a `ListUsersQuery` wrapping the validated `queryParams` and sends it through the `QueryBus`, and a `@QueryHandler` returns `Paginated<ListUsersItem>`. The shared paging schema, the `Paginated` class and the `@ApiPaginatedResponse` decorator are introduced here. Swagger shows the paging params and the paginated item response. Follow the decisions in ticket 07 and ADR 0003.

**Blocked by:** 07

**Status:** ready-for-agent

- [ ] A shared `paginationQueryParamsSchema` (limit default 20, min 1, max 100; offset default 0, min 0) lives in `shared/application/`. `listUsersQueryParamsSchema` extends it.
- [ ] `Paginated<T>` in `shared/application/` is a plain class with `constructor(readonly total: number, readonly items: T[])`, with no swagger import.
- [ ] `@ApiPaginatedResponse(ItemClass)` in `shared/decorators/` documents `{ total, items: ItemClass[] }` through `ApiExtraModels` plus an inline schema.
- [ ] `ListUsersQuery extends Query<Paginated<ListUsersItem>>` with `readonly queryParams`. The handler is a `@QueryHandler` that never calls `persist` or `flush`.
- [ ] `ListUsersItem` is a class with `@ApiProperty` fields (`createdAt` stays a `Date`) and a props constructor. The handler builds each item from an explicit object literal, never from the entity.
- [ ] Swagger documents the `GET /users` paging params from the Zod schema and the paginated response.
- [ ] The existing list-users e2e tests pass unchanged: order, paging, `total`, defaults, each 400 case, and Deleted Users excluded.
- [ ] `pnpm build`, `rtk bypass pnpm lint`, `pnpm exec tsc --noEmit` and `pnpm test:e2e` pass.
