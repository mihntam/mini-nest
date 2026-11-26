import { MikroORM } from "@mikro-orm/pglite";
import { usersOrmConfig } from "../../../src/mikro-orm.config.js";

describe("users migrations", () => {
    it("leave no drift between the User schema and the database", async () => {
        const orm = await MikroORM.init({ ...usersOrmConfig, dbName: "memory://" });
        try {
            await orm.migrator.up();

            expect(await orm.schema.getUpdateSchemaSQL()).toBe("");
        } finally {
            await orm.close();
        }
    });
});
