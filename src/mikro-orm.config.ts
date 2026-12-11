import { Migrator } from "@mikro-orm/migrations";
import { defineConfig, type Options } from "@mikro-orm/postgresql";

function databaseUrl(): string {
    const url = process.env["DATABASE_URL"];
    if (!url) {
        throw new Error("DATABASE_URL is not set");
    }
    return url;
}

export function ormConfig(): Options {
    return defineConfig({
        clientUrl: databaseUrl(),
        extensions: [Migrator],
        migrations: {
            tableName: "migrations",
            path: "dist/modules",
            pathTs: "src/modules",
            glob: "*/persistence/migrations/!(*.d).{js,ts}",
            snapshot: false,
            emit: "ts",
        },
    });
}

// The CLI has no Nest container to supply entities, so it discovers them by glob.
export default function cliOrmConfig(): Options {
    return { ...ormConfig(), entities: ["src/modules/**/persistence/*.schema.ts"] };
}
