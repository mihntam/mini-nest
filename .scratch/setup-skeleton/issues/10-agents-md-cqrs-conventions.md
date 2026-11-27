# 10: AGENTS.md describes the CQRS and Swagger conventions

**What to build:** An agent reading AGENTS.md writes new slices the CQRS + Swagger way without reading old tickets. Update the architecture and convention sections to match the code from tickets 08 and 09 and the decisions in ticket 07 / ADR 0003.

**Blocked by:** 08, 09

**Status:** resolved

- [x] The layout tree shows `shared/application/` and `shared/decorators/` and the slice files (command/query, response, handler, controller).
- [x] The slice naming rule covers payload and queryParams. The old `request` naming is gone.
- [x] The command and query rules are written down: buses, `Command<T>`/`Query<T>`, read-only query handlers, commands returning only an id, path params as their own field.
- [x] The response-class pattern is written down, with the rule "never pass an entity to a response constructor".
- [x] DI ports are written down: an `interface` type plus a `Symbol` token. Swagger is written down: `/swagger`, Zod for inputs, classes for responses, `@ApiPaginatedResponse`.
- [x] The existing OOP/SOLID, `interface` vs `type` and no-comments conventions stay. The text stays short and pointer-style, referencing ADR 0003.
- [x] Every command AGENTS.md documents still runs successfully.

## Comments

- AGENTS.md now points to ADR 0003. Its tree shows `main.ts` (Swagger), `shared/application/`, `shared/decorators/` and the slice files. The **Slices** bullet covers the buses, handlers, commands (`payload`, flush once, id only), queries (`queryParams`, read-only, `Paginated`), path params and the `Payload`/`QueryParams` naming. New bullets cover **Responses**, **Swagger** and **DI ports**. **Imports** says that `src/shared/` is imported through the `#shared/...` alias. **`interface` vs `type`** now treats response shapes as classes.
- Checked each claim against `src/`. These all passed: `pnpm format` (no diff; it ran Prettier then, before `scripts/format.ts` replaced it), oxlint (rc 0), `pnpm tsc --noEmit`, `pnpm build`, `pnpm test`, `pnpm test:e2e` (20/20), `migration:up` on a scratch dir, and `migration:create` ("No changes required"). When oxlint prints nothing, the rtk wrapper on `pnpm lint` reports a JSON parse failure and exits 1. `rtk bypass pnpm lint` is clean.
