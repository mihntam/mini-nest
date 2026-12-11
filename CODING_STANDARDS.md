# Coding standards

Read during review, not during implementation. Judgement calls only; lint, `tsc` and `format:check` already enforce the mechanical rules.

## Tests

- A behaviour spec asserts what a caller observes (status, body, what a later request returns), never handler internals, ORM calls or SQL. The migration specs are the exception.
- A spec gets the app and agent by importing `{ app, request }` from `test/test.setup.ts`, the only place that boots the app and builds the agent. Doing either inside a spec is a defect, except in the migrations-on-boot spec, which tests app infrastructure and boots several apps on databases of its own.
- A spec takes each repository it needs with `app.get(getRepositoryToken(X))` in its own `beforeAll`. A shared helper that wraps this lookup is a defect, and the reviewer does not report Duplicated Code for these lookups. In test code, repetition is cheaper than a helper used fewer than three times.
- `process.env` is assigned in `test/global.setup.ts` only. The migrations-on-boot spec may read `DATABASE_URL` to derive scratch database URLs and set `DATABASE_URL` and `MIGRATIONS_RUN` because each boot needs its own.
- A spec seeds its own rows in `beforeEach` or the test; the setup clears tables before each test. Seeding in `beforeAll` or at module top level is a defect.
- Status checks use the `HttpStatus` enum (`.expect(HttpStatus.OK)`, `expect(res.status).toBe(HttpStatus.CREATED)`), never a bare number.
- Build requests with the supertest methods (`.query()`, `.send()`, `.set()`), never by concatenating a query string or body into the URL.
- Boolean checks use `toBeTruthy()` / `toBeFalsy()`, not `toBe(true)`, `toBe(false)` or `toBeDefined()`.
- Keep Arrange, Act and Assert in that order; no assertion sits in the Arrange block. Blank lines between them are optional.
- A flag that picks a mode is a `boolean` or a union, never the strings `"true"` / `"false"`.

## Names

- A numeric or string constant carries its meaning in its name or is derived from a named input (`MIGRATIONS_LOCK_NAME` hashed in SQL), never a bare magic number.
- A name states what the thing is in the domain (`GLOSSARY.md`), not how it is stored.

## Imports

- Order imports by module path, alphabetically, with node and package imports before project ones. oxlint has no rule for path order, so the reviewer checks it.
- Inside `test/`, use the `#modules/*` and `#shared/*` aliases where they exist; relative imports remain only for `src/app.module` and `src/mikro-orm.config`, which have no alias.

## Configuration

- Read each environment variable in one place that owns it (`mikro-orm.config.ts` for `DATABASE_URL`, `BootMigrations` for `MIGRATIONS_RUN`). A third reader is a defect.
- A network call that can wait forever carries a timeout, so a dead dependency fails the boot with a message instead of hanging it.
