import { posix } from "node:path";
import { parseArgs } from "node:util";

export type MigrationArguments =
    | { ok: true; path: string; name: string; }
    | { ok: false; message: string; };

const migrationsFolder = /^src\/modules\/([a-z0-9-]+)\/persistence\/migrations$/;
const expectedForm = "--path src/modules/<module>/persistence/migrations -n <module>_<label>";

function reject(reason: string): MigrationArguments {
    return { ok: false, message: `${reason}\nExpected: ${expectedForm}` };
}

export function parseMigrationArguments(argv: string[]): MigrationArguments {
    const { values } = parseArgs({
        args: argv,
        options: { path: { type: "string" }, n: { type: "string", short: "n" } },
        strict: false,
    });
    const rawPath = values.path;
    const name = values.n;
    if (typeof rawPath !== "string") {
        return reject("Missing --path.");
    }
    const path = posix.normalize(rawPath).replace(/\/+$/, "");
    const module = migrationsFolder.exec(path)?.[1];
    if (module === undefined) {
        return reject(`Invalid --path "${rawPath}".`);
    }
    if (typeof name !== "string") {
        return reject("Missing -n.");
    }
    if (!name.startsWith(`${module}_`) || name.length === module.length + 1) {
        return reject(`Invalid name "${name}": it must start with "${module}_" and add a label.`);
    }
    return { ok: true, path, name };
}
