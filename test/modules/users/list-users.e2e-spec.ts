import request from "supertest";
import { User } from "#modules/users/domain/user";
import { createTestApp, type TestApp } from "../../support/test-app.js";

function userCreatedAt(email: string, createdAt: string): User {
    const user = new User(email, email.split("@")[0] ?? email);
    user.createdAt = new Date(createdAt);
    return user;
}

describe("GET /users", () => {
    let t: TestApp;

    beforeAll(async () => {
        t = await createTestApp();
        const deleted = userCreatedAt("gone@x.com", "2026-01-04T00:00:00Z");
        deleted.deletedAt = new Date();
        await t.em
            .fork()
            .persist([
                userCreatedAt("ann@x.com", "2026-01-01T00:00:00Z"),
                userCreatedAt("cy@x.com", "2026-01-03T00:00:00Z"),
                userCreatedAt("bob@x.com", "2026-01-02T00:00:00Z"),
                deleted,
            ])
            .flush();
    });

    afterAll(async () => {
        await t.close();
    });

    it("lists Users newest first", async () => {
        const res = await request(t.app.getHttpServer()).get("/users").expect(200);

        expect(res.body.items.map((u: { email: string }) => u.email)).toEqual(["cy@x.com", "bob@x.com", "ann@x.com"]);
        expect(res.body.items[0]).toEqual({
            id: expect.any(String),
            email: "cy@x.com",
            displayName: "cy",
            createdAt: "2026-01-03T00:00:00.000Z",
        });
    });

    it("pages with limit and offset, and total counts every live User", async () => {
        const res = await request(t.app.getHttpServer()).get("/users?limit=1&offset=1").expect(200);

        expect(res.body.items.map((u: { email: string }) => u.email)).toEqual(["bob@x.com"]);
        expect(res.body.total).toBe(3);
    });

    it("defaults to limit 20 and offset 0", async () => {
        const server = t.app.getHttpServer();
        const extra = Array.from({ length: 20 }, (_, i) =>
            userCreatedAt(`old${i}@x.com`, `2025-01-${String(i + 1).padStart(2, "0")}T00:00:00Z`),
        );
        await t.em.fork().persist(extra).flush();

        const res = await request(server).get("/users").expect(200);

        expect(res.body.items).toHaveLength(20);
        expect(res.body.items[0].email).toBe("cy@x.com");
        expect(res.body.total).toBe(23);
    });

    it("leaves Deleted Users out of items and total", async () => {
        const res = await request(t.app.getHttpServer()).get("/users?limit=100").expect(200);

        expect(res.body.items.map((u: { email: string }) => u.email)).not.toContain("gone@x.com");
        expect(res.body.items).toHaveLength(res.body.total);
    });

    it.each(["limit=abc", "offset=abc", "limit=-1", "offset=-1", "limit=101", "limit=0", "limit=1.5"])(
        "returns 400 for %s",
        async (query) => {
            await request(t.app.getHttpServer()).get(`/users?${query}`).expect(400);
        },
    );
});
