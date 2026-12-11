import { Body, Controller, Post } from "@nestjs/common";
import { CommandBus } from "@nestjs/cqrs";
import { ApiCreatedResponse } from "@nestjs/swagger";

import {
    ProvisionUserCommand,
    type ProvisionUserPayload,
    provisionUserPayloadSchema,
} from "./provision-user.command.js";
import { ProvisionUserResponse } from "./provision-user.response.js";

@Controller("users")
export class ProvisionUserController {
    constructor(private readonly commandBus: CommandBus) { }

    @Post()
    @ApiCreatedResponse({ type: ProvisionUserResponse })
    public provision(
        @Body({ schema: provisionUserPayloadSchema }) payload: ProvisionUserPayload,
    ): Promise<ProvisionUserResponse> {
        return this.commandBus.execute(new ProvisionUserCommand(payload));
    }
}
