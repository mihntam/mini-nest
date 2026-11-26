import { Module } from "@nestjs/common";
import { ListUsersController } from "./features/list-users/list-users.controller.js";
import { ListUsersHandler } from "./features/list-users/list-users.handler.js";
import { ProvisionUserController } from "./features/provision-user/provision-user.controller.js";
import { ProvisionUserHandler } from "./features/provision-user/provision-user.handler.js";

/** Composition root of the Users context. Slices under `features/` register here. */
@Module({
    controllers: [ListUsersController, ProvisionUserController],
    providers: [ListUsersHandler, ProvisionUserHandler],
})
export class UsersModule {}
