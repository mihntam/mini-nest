import { Controller, Get, Query } from "@nestjs/common";
import { QueryBus } from "@nestjs/cqrs";

import {
    ListUsersQuery,
    type ListUsersQueryParams,
    listUsersQueryParamsSchema
} from "./list-users.query.js";
import { UsersItem } from "./list-users.response.js";
import { ApiPaginatedResponse } from "#shared/decorators";
import type { Paginated } from "#shared/application";

@Controller("users")
export class ListUsersController {
    constructor(private readonly queryBus: QueryBus) { }

    @Get()
    @ApiPaginatedResponse(UsersItem)
    public list(
        @Query({ schema: listUsersQueryParamsSchema }) queryParams: ListUsersQueryParams,
    ): Promise<Paginated<UsersItem>> {
        return this.queryBus.execute(new ListUsersQuery(queryParams));
    }
}
