# Can this NestJS 12 repo use TypeScript 7?

Researched 2026-11-18. Primary sources only. Local paths are relative to the repo root.

## Short answer

**The language and runtime side works. The Nest CLI does not, not yet.**

- **Decorators are not the problem.** TypeScript 7 (stable since 2026-07-08, latest `7.0.2`) still supports `experimentalDecorators` and `emitDecoratorMetadata`, and it emits the same `__decorate` / `__metadata("design:paramtypes", ...)` output that NestJS dependency injection reads.
- **The blocker is tooling.** TypeScript 7.0 ships no programmatic compiler API. `require("typescript")` exports only `version`. `@nestjs/cli` (latest `12.0.13`) needs that API for `nest build` and `nest start` (with both the tsc and SWC builders), and it deliberately stops with an "install TypeScript 6" error when it finds TS 7.
- **No official support has shipped.** A PR to add support through the new TS 7.1 API is open. The maintainer said to hold it until the 7.1 beta, which came out on 2026-10-20. TS 7.1 stable has not been released.

For this repo: keep `typescript@^6` as the package that `typescript` resolves to. You can add TS 7 next to it as an optional, fast `tsc --noEmit` type-check. Revisit after TS 7.1 is stable and nest-cli PR #3554 (or a successor) is released.

## Evidence

### 1. TypeScript 7 release status

| Claim | Source |
|---|---|
| `latest` = `7.0.2` (published 2026-07-08), `rc` = `7.0.1-rc` (2026-06-18), `beta` = `7.1.0-beta` (2026-10-20), `next` = `7.1.0-dev.20261118.1` | `npm view typescript dist-tags time` |
| TS 7.0 announced 2026-07-08; TS 7.1 Beta announced 2026-10-20 | https://devblogs.microsoft.com/typescript/feed/ , https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/ , https://devblogs.microsoft.com/typescript/announcing-typescript-7-1-beta/ |
| The Go port is published under the normal `typescript` package with a native `tsc` binary. `@typescript/native-preview` stopped at `7.0.0-dev.20260707.2` | `npm view typescript@7.0.2 bin dependencies`, `npm view @typescript/native-preview dist-tags`; the TS 7.0 post, section "Nightly Builds and @typescript/native-preview" |
| `microsoft/typescript-go` is closed and archived. Development moved back to `microsoft/TypeScript` | https://github.com/microsoft/typescript-go/blob/main/README.md ("This Repo Is Closed"); GitHub API reports `archived: true` |

### 2. `experimentalDecorators` + `emitDecoratorMetadata` in TS 7 (the key question)

These are **supported**.

| Claim | Source |
|---|---|
| The TS 7 compiler contains a legacy (experimental) decorators transformer | https://github.com/microsoft/typescript-go/blob/main/internal/transformers/tstransforms/legacydecorators.go |
| The TS 7 compiler contains a decorator-metadata transformer, which turns on when `ExperimentalDecorators` is true | https://github.com/microsoft/typescript-go/blob/main/internal/transformers/tstransforms/metadata.go (`legacyDecorators: opt.CompilerOptions.ExperimentalDecorators.IsTrue()`) |
| The TS 7 baseline output includes `__metadata("design:type", ...)`, `__metadata("design:paramtypes", [String, Number])` and `__metadata("design:returntype", ...)`, which is what Nest reads through `reflect-metadata` | https://github.com/microsoft/typescript-go/blob/main/testdata/baselines/reference/submodule/compiler/decoratorMetadataElidedImport(module=commonjs).js |
| The TS 7.0 list of options that became hard errors does not include `experimentalDecorators` or `emitDecoratorMetadata`. The removed items are `target: es5`, `downlevelIteration`, `moduleResolution: node/node10/classic`, `module: amd/umd/systemjs/none`, `baseUrl`, `esModuleInterop`/`allowSyntheticDefaultImports: false`, `alwaysStrict: false`, and a few syntax forms | TS 7.0 post, section "Updates Since 5.x, and New Behaviors from 6.0" |
| The TS 6.0 announcement, the typescript-go `CHANGES.md` and the TS 7.1 beta post do not mention decorators at all, so no deprecation was found | https://devblogs.microsoft.com/typescript/announcing-typescript-6-0/ , https://github.com/microsoft/typescript-go/blob/main/CHANGES.md (text search for "decorator" and "metadata") |
| The typescript-go README feature table marks "Emit (JS output)" as done and "API" as "not ready" | typescript-go README |

**Not verified:** I did not compile this repo with TS 7. Running `npx typescript@7.0.2 tsc` was blocked by the sandbox in this session. The evidence above is the compiler source and its own test baselines. This repo's `tsconfig.json` uses no option that TS 7 removed: `module`/`moduleResolution` are `nodenext`, `esModuleInterop` and `allowSyntheticDefaultImports` are true, `types` is set explicitly, and `tsconfig.build.json` sets `rootDir: ./src`. It should therefore type-check unchanged, but that is untested.

### 3. Declared `typescript` ranges in NestJS packages (latest)

| Package (latest) | `typescript` declaration | Source |
|---|---|---|
| `@nestjs/core` 12.5.1, `@nestjs/common` 12.5.1, `@nestjs/testing` 12.5.1 | None, no peer dependency on `typescript` | `npm view <pkg> peerDependencies dependencies` |
| `@nestjs/cli` 12.0.13 | **`dependencies.typescript: "~6.0.2"`**, a hard dependency pinned to 6.0.x | `npm view @nestjs/cli dependencies`; https://github.com/nestjs/nest-cli/blob/master/package.json |
| `@nestjs/schematics` 12.0.13 | `peerDependencies.typescript: ">=6.0.0"`, devDependency `^6.0.2` | `npm view @nestjs/schematics peerDependencies devDependencies.typescript` |
| `nestjs/nest` monorepo (its own build) | devDependency `typescript: 5.9.3` | https://github.com/nestjs/nest/blob/master/package.json |

Renovate PRs that bump `typescript` to v7 are still open: nestjs/nest #17299 and nestjs/nest-cli #3513.

The runtime packages never import `typescript`. They only need the emitted decorator metadata, so they work with any compiler that emits it.

### 4. Nest CLI build compatibility

| Claim | Source |
|---|---|
| `nest build`/`start` load the compiler with `require.resolve('typescript', { paths: [process.cwd(), ...] })`, so the **project's** `typescript` wins over the CLI's bundled 6.0 | `node_modules/@nestjs/cli/lib/compiler/typescript-loader.js` (installed 12.0.12); same code on nest-cli `master` `lib/compiler/typescript-loader.ts` |
| The loader checks for `getParsedCommandLineOfConfigFile`. If it is missing, the loader throws: *"The installed TypeScript version (…) does not expose the programmatic compiler API that the Nest CLI requires. TypeScript 7.0 ships the "tsc" executable only; the compiler API is expected to return in 7.1. Please install TypeScript 6 …"* | `node_modules/@nestjs/cli/lib/ui/errors.js`; added by nestjs/nest-cli PR #3478 (merged 2026-07-10) |
| The tsc builder uses `createIncrementalProgram`/`createProgram`. The SWC builder's type checker uses `createWatchProgram`/`createProgram` | `node_modules/@nestjs/cli/lib/compiler/compiler.js`, `node_modules/@nestjs/cli/lib/compiler/swc/type-checker-host.js` |
| The `typescript@7.0.2` package's `"."` export is `./lib/version.cjs`. Its other exports are `./unstable/*` (sync, async, ast, …) only | `npm view typescript@7.0.2 exports` |
| "While TypeScript 7.0 is here, it does not ship with an API. We expect TypeScript 7.1 to ship with a new (and different) API." Microsoft provides `@typescript/typescript6` (binary `tsc6`, re-exports the 6.0 API) for side-by-side installs | TS 7.0 post, section "Running Side-by-Side with TypeScript 6.0" |
| TS 7.1 beta ships a new API with entry points such as `typescript/sync` (with `createProgram` and `emit`) and `typescript/async` | TS 7.1 Beta post, section "TypeScript 7.1 API" |

### 5. Official NestJS statements and issues

- **nestjs/nest #17277**, "Support for typescript 7", closed 2026-07-08. Member micalevisk redirected it to nest-cli. https://github.com/nestjs/nest/issues/17277
- **nestjs/nest-cli #3477**, crash with `getParsedCommandLineOfConfigFile is not a function` on 7.0.2. Kamil Mysliwiec (maintainer) wrote on 2026-07-10: *"for now the only reasonable option is to detect the typescript version and exit early if it's v7, instructing users to install v6 for now? without programmatic API, ts v7 has no use for the CLI atm"*. This led to PR #3478. https://github.com/nestjs/nest-cli/issues/3477
- **nestjs/nest-cli #3479**, "Support TypeScript 7: adapt CLI to work without the programmatic Compiler API", **open**. The maintainer wrote on 2026-07-13: *"Drop using TS compiler API whatsoever and just spawn a dedicated tsc process? Doesn't feel future-proof, I'd rather wait for the programmatic API to become stable."* https://github.com/nestjs/nest-cli/issues/3479
- **nestjs/nest-cli PR #3554**, "support TypeScript 7.1 native API in tsc builder", **open and not merged**. It covers one-shot `nest build` only, has no watch mode, and rejects `paths`, plugins and TS 7.0.x. The maintainer wrote on 2026-09-14: *"lets hold until beta"*. The beta has been out since 2026-10-20. The last activity, on 2026-11-14, is users asking for a status update. https://github.com/nestjs/nest-cli/pull/3554
- **nestjs/nest-cli PR #3536**, auto-fallback to `@typescript/typescript6`. Closed 2026-08-30 **without merging**. https://github.com/nestjs/nest-cli/pull/3536
- I found no page on docs.nestjs.com that documents TS 7 support.

### 6. This repo's tooling

| Item | State | TS 7 impact | Source |
|---|---|---|---|
| `typescript` | `^6.0.2` declared, `6.0.3` installed | n/a | `package.json`, `node_modules/typescript/package.json` |
| `@nestjs/cli` | 12.0.12 installed (12.0.13 latest), tsc builder (no `builder` in `nest-cli.json`) | **Broken** if `typescript` resolves to 7.x | `nest-cli.json`, §4 |
| Vitest 4.1.12 / Vite 8.3.6 (Rolldown/Oxc transform) | Transforms TS without the `typescript` package. Oxc has its own `decorator.legacy` and `emitDecoratorMetadata` options and discovers tsconfig itself | Unaffected by the TS version | `node_modules/.pnpm/rolldown@1.2.16/node_modules/rolldown/dist/shared/binding-*.d.mts` (`DecoratorOptions`, `tsconfig?: 'auto' \| …`) |
| `oxlint-tsgolint` 7.0.2006 | Already built on typescript-go ("powered by typescript-go") and ships its own native binary | Already uses the TS 7 engine; it does not depend on the project's `typescript` | `npm view oxlint-tsgolint description` |
| `@nestjs/schematics` | peer `typescript >=6.0.0` | The range allows 7. Whether the generators run against TS 7 was not checked | §3 |

**Uncertainty:** I believe Vitest takes decorator settings from `tsconfig.json` through Rolldown's automatic tsconfig discovery, but I did not trace this end to end in the Vite source. Either way it does not involve the `typescript` package.

## Recommendation for this repo

1. **Keep `"typescript": "^6.0.2"` for now.** `nest build`, `nest start` and `start:dev` need the TS 6 compiler API.
2. **Optional: use TS 7 for type-checking only**, with the npm-alias layout Microsoft documents (TS 7.0 post):
   ```jsonc
   "devDependencies": {
     "typescript": "npm:@typescript/typescript6@^6.0.2", // what nest-cli resolves
     "@typescript/native": "npm:typescript@^7.0.2"        // fast tsc
   }
   ```
   With this layout, plain `tsc` comes from 7.0 and `tsc6` from 6.0. Nest CLI keeps working because `require('typescript')` returns the TS 6 API. A script such as `"typecheck": "tsc -p tsconfig.json --noEmit"` then gets the speed. This is a convenience, not a requirement. Test it before relying on it: I did not run it here, and pnpm's handling of `.bin` for aliased packages was not checked.
3. **Do not swap `nest build` for raw TS 7 `tsc` just to get speed** unless you accept losing the CLI features: `deleteOutDir`, assets, plugins and watch/restart. TS 7 `tsc` itself would emit correct decorator metadata (§2).
4. **When to revisit:** after TypeScript 7.1 stable is released and an `@nestjs/cli` release includes #3554 or equivalent work on #3479. Check `npm view @nestjs/cli dependencies.typescript` and the #3479 thread.
