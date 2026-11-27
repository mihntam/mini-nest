import { Controller, Get, Query } from "@nestjs/common";
import { QueryBus } from "@nestjs/cqrs";
import type { Paginated } from "../../../../shared/application/paginated.js";
import { ApiPaginatedResponse } from "../../../../shared/decorators/api-paginated-response.decorator.js";
import { ListUsersQuery, type ListUsersQueryParams, listUsersQueryParamsSchema } from "./list-users.query.js";
import { ListUsersItem } from "./list-users.response.js";

@Controller("users")
export class ListUsersController {
    constructor(private readonly queryBus: QueryBus) {}

    @Get()
    @ApiPaginatedResponse(ListUsersItem)
    list(
        @Query({ schema: listUsersQueryParamsSchema }) queryParams: ListUsersQueryParams,
    ): Promise<Paginated<ListUsersItem>> {
        return this.queryBus.execute(new ListUsersQuery(queryParams));
    }
}
