import request from "supertest";
import { User } from "#modules/users/domain/user.js";
import { createTestApp, type TestApp } from "../../support/test-app.js";

describe("POST /users (provision-user)", () => {
    let testApp: TestApp;

    beforeAll(async () => {
        testApp = await createTestApp();
    });

    afterAll(async () => {
        await testApp.close();
    });

    const provision = (body: object) => request(testApp.app.getHttpServer()).post("/users").send(body);

    it("provisions a User and returns 201 with its id", async () => {
        const res = await provision({ email: "ann@x.com", displayName: "Ann" });

        expect(res.status).toBe(201);
        expect(res.body).toEqual({ id: expect.stringMatching(/^[0-9a-f-]{36}$/) });
    });

    it("stores the email lower-cased", async () => {
        const res = await provision({ email: "Bea@Example.COM", displayName: "Bea" });

        const list = await request(testApp.app.getHttpServer()).get("/users?limit=100").expect(200);
        const listed = list.body.items.find((u: { id: string; }) => u.id === res.body.id);
        expect(listed?.email).toBe("bea@example.com");
    });

    it.each([
        ["a missing email", { displayName: "Ann" }, "email"],
        ["an invalid email", { email: "not-an-email", displayName: "Ann" }, "email"],
        ["an empty display name", { email: "e@x.com", displayName: "" }, "displayName"],
        ["an unknown shape", { email: "u@x.com", displayName: "U", role: "admin" }, "role"],
    ])("returns 400 with field-level messages for %s", async (_case, body, field) => {
        const res = await provision(body);

        expect(res.status).toBe(400);
        expect(res.body).toEqual({
            statusCode: 400,
            error: "Bad Request",
            message: expect.arrayContaining([expect.stringContaining(field)]),
        });
    });

    it("returns 409 when a live User already has the email, in any case", async () => {
        expect((await provision({ email: "dup@x.com", displayName: "First" })).status).toBe(201);

        const res = await provision({ email: "DUP@X.com", displayName: "Second" });

        expect(res.status).toBe(409);
    });

    it("provisions an email that only a Deleted User had", async () => {
        const em = testApp.em.fork();
        const gone = new User("gone@x.com", "Gone");
        gone.deletedAt = new Date();
        await em.persist(gone).flush();

        const res = await provision({ email: "gone@x.com", displayName: "Back" });

        expect(res.status).toBe(201);
        expect(res.body.id).not.toBe(gone.id);
    });
});
