import type { EntityRepository } from "@mikro-orm/core";
import { getRepositoryToken } from "@mikro-orm/nestjs";
import { HttpStatus } from "@nestjs/common";
import { User } from "#modules/users/domain/user.js";
import { app, request } from "../../test.setup.js";

const seedUser = (email: string, createdAt: string): User => {
    const user = new User(email, email.split("@")[0] ?? email);
    user.createdAt = new Date(createdAt);
    return user;
};

const emails = (body: { items: { email: string; }[]; }): string[] => {
    return body.items.map((u) => u.email);
};

describe("GET /users", () => {

    let userRepository: EntityRepository<User>;

    beforeAll(() => {
        userRepository = app.get<EntityRepository<User>>(getRepositoryToken(User));
    });

    beforeEach(async () => {
        const deleted = seedUser("gone@x.com", "2026-01-04T00:00:00Z");
        deleted.deletedAt = new Date();

        await userRepository.insertMany([
            seedUser("ann@x.com", "2026-01-01T00:00:00Z"),
            seedUser("cy@x.com", "2026-01-03T00:00:00Z"),
            seedUser("bob@x.com", "2026-01-02T00:00:00Z"),
            deleted,
        ]);
    });

    it("lists Users newest first", async () => {
        const res = await request.get("/users").expect(HttpStatus.OK);

        expect(emails(res.body)).toEqual(["cy@x.com", "bob@x.com", "ann@x.com"]);
        expect(res.body.items[0]).toEqual({
            id: expect.any(String),
            email: "cy@x.com",
            displayName: "cy",
            createdAt: "2026-01-03T00:00:00.000Z",
        });
    });

    it("orders Users created at the same time by id, newest first", async () => {
        const twins = [
            seedUser("twin1@x.com", "2026-02-01T00:00:00Z"),
            seedUser("twin2@x.com", "2026-02-01T00:00:00Z"),
        ].sort((a, b) => a.id.localeCompare(b.id));
        await userRepository.insertMany(twins);

        const res = await request.get("/users").query({ limit: 2 }).expect(HttpStatus.OK);

        expect(emails(res.body)).toEqual(twins.map((u) => u.email).reverse());
    });

    it("pages with limit and offset, and total counts every live User", async () => {
        const res = await request.get("/users")
            .query({
                limit: 1,
                offset: 1
            })
            .expect(HttpStatus.OK);

        expect(emails(res.body)).toEqual(["bob@x.com"]);
        expect(res.body.total).toBe(3);
    });

    it("defaults to limit 20 and offset 0", async () => {
        const extra = Array.from({ length: 20 }, (_, i) =>
            seedUser(`old${i}@x.com`, `2025-01-${String(i + 1).padStart(2, "0")}T00:00:00Z`),
        );
        await userRepository.insertMany(extra);

        const res = await request.get("/users").expect(HttpStatus.OK);

        expect(res.body.items).toHaveLength(20);
        expect(res.body.items[0].email).toBe("cy@x.com");
        expect(res.body.total).toBe(23);
    });

    it("leaves Deleted Users out of items and total", async () => {
        const res = await request.get("/users")
            .query({
                limit: 100
            })
            .expect(HttpStatus.OK);

        expect(emails(res.body)).not.toContain("gone@x.com");
        expect(res.body.items).toHaveLength(res.body.total);
    });

    it("includes Deleted Users with withDeleted=true", async () => {
        const live = await request.get("/users").query({ limit: 100 });

        const res = await request.get("/users")
            .query({
                limit: 100,
                withDeleted: true
            });

        expect(live.status).toBe(HttpStatus.OK);
        expect(res.status).toBe(HttpStatus.OK);
        expect(emails(res.body)).toContain("gone@x.com");
        expect(res.body.total).toBe(live.body.total + 1);
    });

    it("leaves Deleted Users out with withDeleted=false", async () => {
        const res = await request.get("/users")
            .query({
                limit: 100,
                withDeleted: false
            }).expect(HttpStatus.OK);

        expect(emails(res.body)).not.toContain("gone@x.com");
    });

    it.each(["limit=abc",
        "offset=abc",
        "limit=-1",
        "offset=-1",
        "limit=101",
        "limit=0",
        "limit=1.5",
        "withDeleted=maybe"])("returns 400 for %s",

            async (query) => {
                const res = await request.get("/users").query(query);

                expect(res.status).toBe(HttpStatus.BAD_REQUEST);
            },
        );
});
