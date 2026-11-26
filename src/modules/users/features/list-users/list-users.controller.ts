import { Controller, Get, Query } from "@nestjs/common";
import { ListUsersHandler } from "./list-users.handler.js";
import { type ListUsersQuery, listUsersQuerySchema } from "./list-users.query.js";
import type { ListUsersResponse } from "./list-users.response.js";

@Controller("users")
export class ListUsersController {
    constructor(private readonly handler: ListUsersHandler) {}

    @Get()
    list(@Query({ schema: listUsersQuerySchema }) query: ListUsersQuery): Promise<ListUsersResponse> {
        return this.handler.execute(query);
    }
}
