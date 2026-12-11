import { MikroORM } from "@mikro-orm/postgresql";
import { Injectable } from "@nestjs/common";
import { Client } from "pg";

const MIGRATIONS_LOCK_NAME = "mini-nest:migrations";
const CONNECTION_TIMEOUT_MILLIS = 5_000;

@Injectable()
export class BootMigrations {
    constructor(private readonly orm: MikroORM) { }

    async run(): Promise<void> {
        if (process.env["MIGRATIONS_RUN"] === "false") {
            return;
        }
        const lockConnection = new Client({
            connectionString: this.orm.config.get("clientUrl"),
            connectionTimeoutMillis: CONNECTION_TIMEOUT_MILLIS,
        });
        await lockConnection.connect();
        try {
            await lockConnection.query("SELECT pg_advisory_lock(hashtext($1))", [MIGRATIONS_LOCK_NAME]);
            await this.orm.migrator.up();
        } finally {
            await lockConnection.query("SELECT pg_advisory_unlock(hashtext($1))", [MIGRATIONS_LOCK_NAME]);
            await lockConnection.end();
        }
    }
}
