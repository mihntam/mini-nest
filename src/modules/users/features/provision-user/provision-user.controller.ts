import { Body, Controller, Post } from "@nestjs/common";
import { ProvisionUserHandler } from "./provision-user.handler.js";
import { type ProvisionUserRequest, provisionUserRequestSchema } from "./provision-user.request.js";
import type { ProvisionUserResponse } from "./provision-user.response.js";

@Controller("users")
export class ProvisionUserController {
    constructor(private readonly handler: ProvisionUserHandler) {}

    @Post()
    provision(
        @Body({ schema: provisionUserRequestSchema }) body: ProvisionUserRequest,
    ): Promise<ProvisionUserResponse> {
        return this.handler.execute(body);
    }
}
