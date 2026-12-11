import { MikroORM } from "@mikro-orm/postgresql";
import { app } from "../../test.setup.js";

describe("users migrations", () => {
    it("leaves no drift between the entities and the migrated database", async () => {
        const orm = app.get(MikroORM);

        const sql = await orm.schema.getUpdateSchemaSQL();

        expect(sql).toBe("");
    });
});
