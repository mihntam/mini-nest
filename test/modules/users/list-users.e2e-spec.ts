import request from "supertest";
import { User } from "#modules/users/domain/user.js";
import { createTestApp, type TestApp } from "../../support/test-app.js";

function seedUser(email: string, createdAt: string): User {
    const user = new User(email, email.split("@")[0] ?? email);
    user.createdAt = new Date(createdAt);
    return user;
}

describe("GET /users", () => {
    let testApp: TestApp;

    beforeAll(async () => {
        testApp = await createTestApp();
        const deleted = seedUser("gone@x.com", "2026-01-04T00:00:00Z");
        deleted.deletedAt = new Date();
        await testApp.em
            .fork()
            .persist([
                seedUser("ann@x.com", "2026-01-01T00:00:00Z"),
                seedUser("cy@x.com", "2026-01-03T00:00:00Z"),
                seedUser("bob@x.com", "2026-01-02T00:00:00Z"),
                deleted,
            ])
            .flush();
    });

    afterAll(async () => {
        await testApp.close();
    });

    it("lists Users newest first", async () => {
        const res = await request(testApp.app.getHttpServer())
            .get("/users")
            .expect(200);

        expect(res.body.items.map((u: { email: string; }) => u.email)).toEqual(["cy@x.com", "bob@x.com", "ann@x.com"]);

        expect(res.body.items[0]).toEqual({
            id: expect.any(String),
            email: "cy@x.com",
            displayName: "cy",
            createdAt: "2026-01-03T00:00:00.000Z",
        });
    });

    it("pages with limit and offset, and total counts every live User", async () => {
        const res = await request(testApp.app.getHttpServer()).get("/users?limit=1&offset=1").expect(200);

        expect(res.body.items.map((u: { email: string; }) => u.email)).toEqual(["bob@x.com"]);
        expect(res.body.total).toBe(3);
    });

    it("defaults to limit 20 and offset 0", async () => {
        const server = testApp.app.getHttpServer();
        const extra = Array.from({ length: 20 }, (_, i) =>
            seedUser(`old${i}@x.com`, `2025-01-${String(i + 1).padStart(2, "0")}T00:00:00Z`),
        );
        await testApp.em.fork().persist(extra).flush();

        const res = await request(server).get("/users").expect(200);

        expect(res.body.items).toHaveLength(20);
        expect(res.body.items[0].email).toBe("cy@x.com");
        expect(res.body.total).toBe(23);
    });

    it("leaves Deleted Users out of items and total", async () => {
        const res = await request(testApp.app.getHttpServer()).get("/users?limit=100").expect(200);

        expect(res.body.items.map((u: { email: string; }) => u.email)).not.toContain("gone@x.com");
        expect(res.body.items).toHaveLength(res.body.total);
    });

    it("includes Deleted Users with withDeleted=true", async () => {
        const live = await request(testApp.app.getHttpServer()).get("/users?limit=100").expect(200);
        const res = await request(testApp.app.getHttpServer()).get("/users?limit=100&withDeleted=true").expect(200);

        expect(res.body.items.map((u: { email: string; }) => u.email)).toContain("gone@x.com");
        expect(res.body.total).toBe(live.body.total + 1);
    });

    it("leaves Deleted Users out with withDeleted=false", async () => {
        const res = await request(testApp.app.getHttpServer()).get("/users?limit=100&withDeleted=false").expect(200);

        expect(res.body.items.map((u: { email: string; }) => u.email)).not.toContain("gone@x.com");
    });

    it.each(["limit=abc", "offset=abc", "limit=-1", "offset=-1", "limit=101", "limit=0", "limit=1.5", "withDeleted=maybe"])(
        "returns 400 for %s",
        async (query) => {
            await request(testApp.app.getHttpServer()).get(`/users?${query}`).expect(400);
        },
    );
});
