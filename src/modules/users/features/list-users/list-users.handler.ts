import { EntityManager } from "@mikro-orm/pglite";
import { Injectable } from "@nestjs/common";
import { User } from "../../domain/user.js";
import type { ListUsersQuery } from "./list-users.query.js";
import type { ListUsersResponse } from "./list-users.response.js";

@Injectable()
export class ListUsersHandler {
    constructor(private readonly em: EntityManager) {}

    /** Live Users only: the `softDelete` filter drops Deleted Users from items and total. */
    async execute({ limit, offset }: ListUsersQuery): Promise<ListUsersResponse> {
        const [users, total] = await this.em.findAndCount(
            User,
            {},
            { orderBy: { createdAt: "desc", id: "desc" }, limit, offset },
        );
        return {
            items: users.map(({ id, email, displayName, createdAt }) => ({ id, email, displayName, createdAt })),
            total,
        };
    }
}
