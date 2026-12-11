# Modular monolith, vertical slices inside each module

The app is one process split into one Nest module per bounded context, under `src/modules/<context>/`. Inside a module, code is organised by use case (`features/<use-case>/`), not by layer. Each module has a framework-free `domain/` and a `persistence/` folder for its ORM mapping. Other modules may import only its `contracts/` folder or its `*.module` file. Slices never import each other. Slices inject MikroORM's `EntityManager`, its generic `EntityRepository<T>`, or both; there is no hand-written repository per aggregate. oxlint `no-restricted-imports` enforces these boundaries in `src/` only. Tests have white-box access.

We picked this over layered Clean Architecture per module (`application/`, `infrastructure/`, `presentation/`). Layers spread one use case across four folders and add a repository port for every aggregate, which a small team does not need. The module boundary is the part that is hard to undo, so it is the part we enforce. See `docs/research/modular-clean-architecture.md` and `docs/research/vertical-slice-and-result-pattern.md`.

## Consequences

- The Result pattern, an `AppError` hierarchy and a ProblemDetails (RFC 9457) filter are deferred. Until then, expected failures throw Nest's built-in HTTP exceptions.
- An abstract-class port is added only where it earns its keep: cross-module APIs, external systems, or an aggregate whose persistence is complex. (Amended by ADR 0003: a port is an `interface` plus a `Symbol` token, not an abstract class.)
- A slice that injects `EntityRepository<T>` needs `T` registered with `MikroOrmModule.forFeature` in its module. Writes still flush through `EntityManager`, because a repository has no `flush`.
- An oxlint `overrides` entry replaces the base rule's options instead of merging with them, so every override repeats the cross-module pattern.
