import { Query } from "@nestjs/cqrs";
import type { z } from "zod";
import type { Paginated } from "../../../../shared/application/paginated.js";
import { paginationQueryParamsSchema } from "../../../../shared/application/pagination-query-params.schema.js";
import type { ListUsersItem } from "./list-users.response.js";

export const listUsersQueryParamsSchema = paginationQueryParamsSchema.extend({});

export type ListUsersQueryParams = z.output<typeof listUsersQueryParamsSchema>;

export class ListUsersQuery extends Query<Paginated<ListUsersItem>> {
    constructor(readonly queryParams: ListUsersQueryParams) {
        super();
    }
}
