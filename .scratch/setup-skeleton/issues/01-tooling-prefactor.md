# 01: Tooling prefactor — strict TypeScript, `#modules` alias, clean starter

**What to build:** Prepare the repo so later tickets can drop modules in. Turn on the strict TypeScript profile, require Node 24.16+, and make the `#modules/*` import alias resolve the same way in type-check, build, watch, tests and lint. Point both Vitest configs at `test/**`. Remove the hello-world `AppController`, `AppService` and their e2e test, so `AppModule` is empty and the app still boots. See spec `.scratch/setup-skeleton/spec.md` § Tooling and § Architecture.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] tsconfig enables `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride`, `noImplicitReturns`, `noFallthroughCasesInSwitch`, `noPropertyAccessFromIndexSignature` and `verbatimModuleSyntax`. It drops `strictPropertyInitialization: false` and does not enable `erasableSyntaxOnly`.
- [ ] `engines.node` is `>= 24.16`.
- [ ] package.json `imports` declares `#modules/*`, with the `source` condition pointing at the source modules folder and `default` at the built one. tsconfig sets `customConditions: ["source"]`. Both Vitest configs add `source` ahead of the default server resolve conditions.
- [ ] An alias import (no extension) resolves under `tsc --noEmit`, `pnpm build` + `node dist/main.js`, `pnpm start:dev`, Vitest and oxlint. Prove it with a throwaway module, then delete it.
- [ ] Unit glob is `test/**/*.spec.ts` and e2e glob is `test/**/*.e2e-spec.ts`.
- [ ] The hello-world controller, service and e2e test are gone. `AppModule` holds no business providers.
- [ ] `pnpm build`, `pnpm lint` and the type-check pass. The test commands pass, or exit cleanly with no tests.
