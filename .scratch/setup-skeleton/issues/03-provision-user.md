# 03: Provision a User

**What to build:** An operator can **Provision** a User with `POST /users` and `{ email, displayName }`, and gets back 201 `{ id }`. The email is stored lower-cased. Malformed bodies return 400 with field-level messages. An email that a live User already has returns 409. An email that only a Deleted User had can be provisioned again. See spec § Users context (slice `provision-user`), § Validation, § Architecture (handler flushes once; a unique violation maps to 409), and user stories 1–6.

**Blocked by:** 02

**Status:** ready-for-agent

- [ ] The slice lives in its own folder under the Users module's features, with its controller, handler, Zod request schema and response shape. Validation comes from `@Body({ schema })` and the global pipe.
- [ ] e2e (HTTP against the real `AppModule`): 201 with an id.
- [ ] e2e: the email is stored lower-cased. Check it by reading the row through the `EntityManager`; `list-users` is built separately.
- [ ] e2e: 400 with the pipe's default body for a missing email, an invalid email, an empty display name and an unknown shape.
- [ ] e2e: 409 when the email (in any case) already belongs to a live User.
- [ ] e2e: 201 when the email belongs only to a Deleted User, seeded by setting `deletedAt` through the `EntityManager`.
- [ ] `pnpm build`, `pnpm lint`, the type-check and `pnpm test:e2e` pass.
