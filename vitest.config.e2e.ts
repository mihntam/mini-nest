import { defaultServerConditions } from "vite";
import { defineConfig } from "vitest/config";

export default defineConfig({
    resolve: { tsconfigPaths: true },
    // `source` points the `#modules/*` subpath import at the TypeScript sources.
    ssr: { resolve: { conditions: ["source", ...defaultServerConditions] } },
    test: {
        globals: true,
        root: "./",
        include: ["test/**/*.e2e-spec.ts"],
        passWithNoTests: true,
        // Every e2e file gets a throwaway in-memory PGlite database.
        env: { PGLITE_DATA_DIR: "memory://" },
    },
});
