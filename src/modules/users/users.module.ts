import { Module } from "@nestjs/common";
import { ListUsersController } from "./features/list-users/list-users.controller.js";
import { ListUsersHandler } from "./features/list-users/list-users.handler.js";

/** Composition root of the Users context. Slices under `features/` register here. */
@Module({
    controllers: [ListUsersController],
    providers: [ListUsersHandler],
})
export class UsersModule {}
