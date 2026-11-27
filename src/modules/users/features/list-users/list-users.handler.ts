import type { EntityRepository } from "@mikro-orm/core";
import { InjectRepository } from "@mikro-orm/nestjs";
import { type IQueryHandler, QueryHandler } from "@nestjs/cqrs";

import { Paginated } from "#shared/application";
import { User } from "../../domain/user.js";
import { ListUsersQuery } from "./list-users.query.js";
import { UserItem } from "./list-users.response.js";

@QueryHandler(ListUsersQuery)
export class ListUsersHandler implements IQueryHandler<ListUsersQuery> {
    constructor(
        @InjectRepository(User)
        private readonly userRepository: EntityRepository<User>) { }

    public async execute({ queryParams: {
        limit,
        offset,
        withDeleted } }: ListUsersQuery): Promise<Paginated<UserItem>> {

        const [users, total] = await this.userRepository.findAndCount({

        }, {
            filters: { softDelete: !withDeleted },
            orderBy: { createdAt: "DESC", id: "DESC" },
            offset,
            limit,
        });

        const items = users.map(({ id, email, displayName, createdAt }) =>
            new UserItem({ id, email, displayName, createdAt }));

        return new Paginated(total, items);
    }
}
