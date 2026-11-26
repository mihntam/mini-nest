import { User } from "#modules/users/domain/user";
import { withDeleted } from "../../../src/shared/persistence/base.schema.js";
import { createTestApp, type TestApp } from "../../support/test-app.js";

describe("users persistence", () => {
    let t: TestApp;

    beforeAll(async () => {
        t = await createTestApp();
    });

    afterAll(async () => {
        await t.close();
    });

    it("hides Deleted Users unless withDeleted is passed", async () => {
        const em = t.em.fork();
        const live = new User("Ann@X.com", "Ann");
        const deleted = new User("bob@x.com", "Bob");
        deleted.deletedAt = new Date();
        await em.persist([live, deleted]).flush();

        const reader = t.em.fork();
        const visible = await reader.find(User, {});
        const all = await reader.find(User, {}, withDeleted);

        expect(visible.map((u) => u.email)).toEqual(["ann@x.com"]);
        expect(all.map((u) => u.email).sort()).toEqual(["ann@x.com", "bob@x.com"]);
    });

    it("lets a Deleted User's email be used again, but not a live User's", async () => {
        const em = t.em.fork();
        const gone = new User("cy@x.com", "Cy");
        gone.deletedAt = new Date();
        await em.persist(gone).flush();

        await em.persist(new User("cy@x.com", "Cy again")).flush();

        await expect(t.em.fork().persist(new User("CY@x.com", "Dup")).flush()).rejects.toThrow(/uq_users_email/);
    });
});
