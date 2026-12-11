import type { EntityRepository } from "@mikro-orm/core";
import { getRepositoryToken } from "@mikro-orm/nestjs";
import { HttpStatus } from "@nestjs/common";
import { User } from "#modules/users/domain/user.js";
import { app, request } from "../../test.setup.js";

describe("POST /users (provision-user)", () => {
    const provision = (body: object) => request.post("/users").send(body);


    let userRepository: EntityRepository<User>;

    beforeAll(() => {
        userRepository = app.get<EntityRepository<User>>(getRepositoryToken(User));
    });


    it("provisions a User and returns 201 with its id", async () => {
        const res = await provision({ email: "ann@x.com", displayName: "Ann" });

        expect(res.status).toBe(HttpStatus.CREATED);
        expect(res.body).toEqual({ id: expect.stringMatching(/^[0-9a-f-]{36}$/) });
    });

    it("stores the email lower-cased", async () => {
        const res = await provision({ email: "Bea@Example.COM", displayName: "Bea" });

        const list = await request.get("/users").query({ limit: 100 }).expect(HttpStatus.OK);
        const listed = list.body.items.find((u: { id: string; }) => u.id === res.body.id);
        expect(listed?.email).toBe("bea@example.com");
    });

    it("stores the display name trimmed", async () => {
        const res = await provision({ email: "ann@x.com", displayName: "  Ann  " });

        const list = await request.get("/users").expect(HttpStatus.OK);
        expect(res.status).toBe(HttpStatus.CREATED);
        expect(list.body.items[0].displayName).toBe("Ann");
    });

    it.each([
        ["a missing email", { displayName: "Ann" }, "email"],
        ["an invalid email", { email: "not-an-email", displayName: "Ann" }, "email"],
        ["an empty display name", { email: "e@x.com", displayName: "" }, "displayName"],
        ["a blank display name", { email: "b@x.com", displayName: "   " }, "displayName"],
        ["a too long display name", { email: "l@x.com", displayName: "a".repeat(256) }, "displayName"],
        ["a too long email", { email: `${"a".repeat(250)}@x.com`, displayName: "L" }, "email"],
        ["an unknown shape", { email: "u@x.com", displayName: "U", role: "admin" }, "role"],
    ])("returns 400 with field-level messages for %s", async (_case, body, field) => {
        const res = await provision(body);

        expect(res.status).toBe(HttpStatus.BAD_REQUEST);
        expect(res.body).toEqual({
            statusCode: HttpStatus.BAD_REQUEST,
            error: "Bad Request",
            message: expect.arrayContaining([expect.stringContaining(field)]),
        });
    });

    it("returns 409 when a live User already has the email, in any case", async () => {
        const first = await provision({ email: "dup@x.com", displayName: "First" });

        const res = await provision({ email: "DUP@X.com", displayName: "Second" });

        expect(first.status).toBe(HttpStatus.CREATED);
        expect(res.status).toBe(HttpStatus.CONFLICT);
    });

    it("provisions an email that only a Deleted User had", async () => {
        const gone = new User("gone@x.com", "Gone");
        gone.deletedAt = new Date();
        await userRepository.insert(gone);

        const res = await provision({ email: "gone@x.com", displayName: "Back" });

        expect(res.status).toBe(HttpStatus.CREATED);
        expect(res.body.id).not.toBe(gone.id);
    });
});
