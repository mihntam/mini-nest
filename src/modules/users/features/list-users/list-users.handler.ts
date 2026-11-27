import { EntityManager } from "@mikro-orm/pglite";
import { type IQueryHandler, QueryHandler } from "@nestjs/cqrs";
import { Paginated } from "../../../../shared/application/paginated.js";
import { User } from "../../domain/user.js";
import { ListUsersQuery } from "./list-users.query.js";
import { ListUsersItem } from "./list-users.response.js";

@QueryHandler(ListUsersQuery)
export class ListUsersHandler implements IQueryHandler<ListUsersQuery> {
    constructor(private readonly em: EntityManager) {}

    async execute({ queryParams: { limit, offset } }: ListUsersQuery): Promise<Paginated<ListUsersItem>> {
        const [users, total] = await this.em.findAndCount(
            User,
            {},
            { orderBy: { createdAt: "desc", id: "desc" }, limit, offset },
        );
        const items = users.map(
            ({ id, email, displayName, createdAt }) => new ListUsersItem({ id, email, displayName, createdAt }),
        );
        return new Paginated(total, items);
    }
}
