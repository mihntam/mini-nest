import { randomUUID } from "node:crypto";
import { type NestNodeApplication, NodeAdapter } from "@nestjs/platform-node";
import { Test } from "@nestjs/testing";
import { Client } from "pg";
import { AppModule } from "../../../src/app.module.js";

describe("migrations on boot", () => {
    const serverUrl = process.env["DATABASE_URL"] as string;
    let name: string;
    let url: string;

    const query = async (connectionString: string, sql: string): Promise<Record<string, string>[]> => {
        const client = new Client({ connectionString });
        await client.connect();
        try {
            return (await client.query(sql)).rows;
        } finally {
            await client.end();
        }
    };

    const boot = async (databaseUrl: string, migrationsRun: boolean): Promise<NestNodeApplication> => {
        process.env["DATABASE_URL"] = databaseUrl;
        process.env["MIGRATIONS_RUN"] = String(migrationsRun);
        const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
        return moduleRef.createNestApplication<NestNodeApplication>(new NodeAdapter()).init();
    };

    beforeEach(async () => {
        name = `test_${randomUUID().replaceAll("-", "")}`;
        url = serverUrl.replace(/\/[^/]*$/, `/${name}`);
        await query(serverUrl, `CREATE DATABASE ${name}`);
    });

    afterEach(async () => {
        await query(serverUrl, `DROP DATABASE ${name} WITH (FORCE)`);
    });

    afterAll(() => {
        process.env["DATABASE_URL"] = serverUrl;
        delete process.env["MIGRATIONS_RUN"];
    });

    it("creates the users table and records users_initial when MIGRATIONS_RUN=true", async () => {
        await (await boot(url, true)).close();

        const tables = await query(url, "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'");
        const history = await query(url, "SELECT name FROM migrations");
        expect(tables.map((row) => row["table_name"])).toContain("users");
        expect(history.filter((row) => row["name"]?.endsWith("users_initial"))).toHaveLength(1);
    });

    it("boots a second time on the same database without adding history rows", async () => {
        await (await boot(url, true)).close();
        const before = await query(url, "SELECT name FROM migrations");

        await (await boot(url, true)).close();

        expect(await query(url, "SELECT name FROM migrations")).toEqual(before);
    });

    it("creates no tables when MIGRATIONS_RUN=false", async () => {
        await (await boot(url, false)).close();

        const tables = await query(url, "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'");
        expect(tables).toEqual([]);
    });

    it("leaves one history row per migration when two apps boot at once", async () => {
        const apps = await Promise.all([boot(url, true), boot(url, true)]);
        await Promise.all(apps.map((app) => app.close()));

        const names = (await query(url, "SELECT name FROM migrations")).map((row) => row["name"]);
        expect(names.length).toBeGreaterThan(0);
        expect(new Set(names).size).toBe(names.length);
    });

    it("rejects the boot when a migration fails", async () => {
        await query(url, "CREATE TABLE users (id int)");

        await expect(boot(url, true)).rejects.toThrow();
    });

    it("rejects the boot within the connection timeout when the database is unreachable", async () => {
        const bootAttempt = boot("postgres://postgres:postgres@192.0.2.1:5432/postgres", true);

        await expect(bootAttempt).rejects.toThrow();
    }, 15_000);
});
