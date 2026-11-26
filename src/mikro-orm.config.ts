import { mkdirSync } from "node:fs";
import { Migrator } from "@mikro-orm/migrations";
import { defineConfig, type Options } from "@mikro-orm/pglite";
import { usersEntities } from "./modules/users/persistence/index.js";
import { BaseEntitySchema } from "./shared/persistence/base.schema.js";

/** PGlite data directory. `PGLITE_DATA_DIR=memory://` gives a throwaway in-memory database. */
function dataDir(): string {
    const dir = process.env["PGLITE_DATA_DIR"] ?? ".data/pglite";
    if (!dir.startsWith("memory:")) {
        // PGlite does not create missing parent folders.
        mkdirSync(dir, { recursive: true });
    }
    return dir;
}

/** One config per module (ADR 0002): its own entities, migrations folder and history table. */
function moduleConfig(name: string, entities: NonNullable<Options["entities"]>): Options {
    return defineConfig({
        contextName: name,
        dbName: dataDir(),
        entities: [BaseEntitySchema, ...entities],
        extensions: [Migrator],
        migrations: {
            path: `dist/modules/${name}/persistence/migrations`,
            pathTs: `src/modules/${name}/persistence/migrations`,
            tableName: `mikro_orm_migrations_${name}`,
            snapshotName: `.snapshot-${name}`,
            // The default `js` emit writes CommonJS, which breaks in this ESM package.
            emit: "ts",
        },
    });
}

export const usersOrmConfig = moduleConfig("users", usersEntities);

/** Module configs, in the order their migrations are applied. */
export const moduleOrmConfigs = [usersOrmConfig];

/** The app's config: every module's entities, read from the environment at boot. No migrations. */
export function appOrmConfig(): Options {
    // Each module config repeats `BaseEntitySchema`; the Set keeps one copy.
    const entities = new Set(moduleOrmConfigs.flatMap((config) => config.entities ?? []));
    return defineConfig({
        dbName: dataDir(),
        entities: [...entities],
    });
}

// The CLI picks one entry with `--context <module>`.
export default moduleOrmConfigs;
