# AGENTS.md
This file provides guidance to agents when working with code in this repository.


## Commands

Package manager is pnpm.

- `pnpm start:dev` — run with watch (`PORT` env, default 3000)
- `pnpm build` — `nest build` via `tsconfig.build.json` (rootDir `src`, outputs `dist/`, excludes tests)
- `pnpm lint` — oxlint with type-aware rules (`oxlint-tsgolint`); `no-floating-promises` is an error
- `pnpm format` — Prettier: 4-space indent, double quotes, trailing commas, width 120
- `pnpm test` — unit tests, `src/**/*.spec.ts`
- `pnpm test:e2e` — e2e tests, `test/**/*.e2e-spec.ts` (separate `vitest.config.e2e.ts`)
- Single test: `pnpm vitest run src/path/to/file.spec.ts -t "test name"` (e2e: add `--config ./vitest.config.e2e.ts`)

## Architecture

Fresh NestJS 12 starter: `AppModule` wires `AppController` and `AppService`. `src/main.ts` boots with `NestFactory.create` on the Express platform, using top-level `await`.

- ESM throughout (`"type": "module"`, `module: nodenext`): relative imports need the `.js` extension, including in tests.
- Vitest runs with `globals: true` (`describe`/`it`/`vi` need no import) and `tsconfigPaths`, so path aliases from `nest g library` resolve in tests.
- Decorator DI relies on `emitDecoratorMetadata` + `experimentalDecorators` in `tsconfig.json`.
- E2E tests build the real `AppModule` with `Test.createTestingModule` and hit it with supertest.


## Agent skills

### Issue tracker

Issues are tracked as local markdown files under `.scratch/<feature>/`. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default triage labels are used as-is: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human` and `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context layout: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

## Research answers

When answering a research or investigation question, keep prose short. Prefer diagrams (Mermaid or ASCII) and pseudocode over paragraphs to explain flows, structure, and findings.
