import { Query } from "@nestjs/cqrs";
import { z } from "zod";

import { type Paginated, paginationQueryParamsSchema } from "#shared/application";
import type { UsersItem } from "./list-users.response.js";

export const listUsersQueryParamsSchema = paginationQueryParamsSchema.extend({
    withDeleted: z.stringbool().default(false),
});

export type ListUsersQueryParams = z.output<typeof listUsersQueryParamsSchema>;

export class ListUsersQuery extends Query<Paginated<UsersItem>> {
    constructor(readonly queryParams: ListUsersQueryParams) {
        super();
    }
}
