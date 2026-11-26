import { defaultServerConditions } from "vite";
import { defineConfig } from "vitest/config";

export default defineConfig({
    // Resolves the path aliases declared in tsconfig.json, including the ones
    // added by `nest g library`. Requires Vite 8, which ships this option.
    resolve: { tsconfigPaths: true },
    // `source` points the `#modules/*` subpath import at the TypeScript sources.
    ssr: { resolve: { conditions: ["source", ...defaultServerConditions] } },
    test: {
        globals: true,
        root: "./",
        include: ["test/**/*.spec.ts"],
        passWithNoTests: true,
    },
});
