# 10: AGENTS.md describes the CQRS and Swagger conventions

**What to build:** An agent reading AGENTS.md writes new slices the CQRS + Swagger way without reading old tickets. Update the architecture and convention sections to match the code from tickets 08 and 09 and the decisions in ticket 07 / ADR 0003.

**Blocked by:** 08, 09

**Status:** ready-for-agent

- [ ] The layout tree shows `shared/application/` and `shared/decorators/` and the slice files (command/query, response, handler, controller).
- [ ] The slice naming rule covers payload and queryParams. The old `request` naming is gone.
- [ ] The command and query rules are written down: buses, `Command<T>`/`Query<T>`, read-only query handlers, commands returning only an id, path params as their own field.
- [ ] The response-class pattern is written down, with the rule "never pass an entity to a response constructor".
- [ ] DI ports are written down: an `interface` type plus a `Symbol` token. Swagger is written down: `/swagger`, Zod for inputs, classes for responses, `@ApiPaginatedResponse`.
- [ ] The existing OOP/SOLID, `interface` vs `type` and no-comments conventions stay. The text stays short and pointer-style, referencing ADR 0003.
- [ ] Every command AGENTS.md documents still runs successfully.
