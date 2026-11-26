# 04: List Users

**What to build:** An operator can list Users with `GET /users?limit&offset` and gets `{ items: [{ id, email, displayName, createdAt }], total }`, newest first. `limit` defaults to 20 (max 100) and `offset` to 0. An invalid paging value returns 400 instead of being clamped. Deleted Users are left out of both items and total. See spec § Users context (slice `list-users`), § Validation, and user stories 7–11.

**Blocked by:** 02

**Status:** ready-for-agent

- [ ] The slice lives in its own folder under the Users module's features, with its controller, handler, Zod query schema and response shape. Validation comes from `@Query({ schema })` and the global pipe.
- [ ] e2e: items are ordered by `createdAt` descending. Seed Users through the `EntityManager`; the provision slice is built separately.
- [ ] e2e: `limit`/`offset` paging works and `total` reflects all live Users. With no params, the defaults apply.
- [ ] e2e: 400 when `limit` or `offset` is non-numeric or negative, or `limit` is over 100.
- [ ] e2e: a Deleted User is excluded from both items and total.
- [ ] `pnpm build`, `pnpm lint`, the type-check and `pnpm test:e2e` pass.
