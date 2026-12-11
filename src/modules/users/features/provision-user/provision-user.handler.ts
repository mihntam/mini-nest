import { UniqueConstraintViolationException } from "@mikro-orm/core";
import { EntityManager } from "@mikro-orm/postgresql";
import { ConflictException } from "@nestjs/common";
import { CommandHandler, type ICommandHandler } from "@nestjs/cqrs";

import { User } from "../../domain/user.js";
import { ProvisionUserCommand } from "./provision-user.command.js";
import { ProvisionUserResponse } from "./provision-user.response.js";

@CommandHandler(ProvisionUserCommand)
export class ProvisionUserHandler implements ICommandHandler<ProvisionUserCommand> {
    constructor(private readonly em: EntityManager) { }

    public async execute({ payload }: ProvisionUserCommand): Promise<ProvisionUserResponse> {
        const user = new User(payload.email, payload.displayName);

        try {
            await this.em.persist(user).flush();
        } catch (error) {

            if (error instanceof UniqueConstraintViolationException) {
                throw new ConflictException("A live User already has this email");
            }

            throw error;
        }

        return new ProvisionUserResponse({ id: user.id });
    }
}
