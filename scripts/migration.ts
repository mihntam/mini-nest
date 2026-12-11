import { Migrator } from "@mikro-orm/migrations";
import { MikroORM } from "@mikro-orm/postgresql";
import cliOrmConfig from "../src/mikro-orm.config.js";
import { parseMigrationArguments } from "./migration-arguments.js";

type Mode = "generate" | "create";

function readMode(value: string | undefined): Mode | undefined {
    return value === "generate" || value === "create" ? value : undefined;
}

async function run(mode: Mode, argv: string[]): Promise<number> {
    const parsed = parseMigrationArguments(argv);
    if (!parsed.ok) {
        console.error(parsed.message);
        return 1;
    }
    const orm = await MikroORM.init(cliOrmConfig());
    try {
        const migrator = orm.migrator as Migrator;
        if (mode === "generate" && ((await migrator.getPending()).length > 0)) {
            console.error("Pending migrations exist. Run `pnpm migration:up` before `migration:generate`.");
            return 1;
        }
        const blank = mode === "create";
        const { fileName } = await migrator.create(parsed.path, blank, false, parsed.name);
        console.log(fileName === "" ? "No changes: no migration written." : `Created ${fileName}`);
        return 0;
    } finally {
        await orm.close();
    }
}

const mode = readMode(process.argv[2]);
if (mode === undefined) {
    console.error("Usage: migration.ts <generate|create> --path <dir> -n <module>_<label>");
    process.exit(1);
}
process.exitCode = await run(mode, process.argv.slice(3));
