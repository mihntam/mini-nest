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
        globalSetup: ["./test/global.setup.ts"],
        fileParallelism: false,
        passWithNoTests: true,
    },
});
