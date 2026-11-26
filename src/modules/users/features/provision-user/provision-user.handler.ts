import { UniqueConstraintViolationException } from "@mikro-orm/core";
import { EntityManager } from "@mikro-orm/pglite";
import { ConflictException, Injectable } from "@nestjs/common";
import { User } from "../../domain/user.js";
import type { ProvisionUserRequest } from "./provision-user.request.js";
import type { ProvisionUserResponse } from "./provision-user.response.js";

@Injectable()
export class ProvisionUserHandler {
    constructor(private readonly em: EntityManager) {}

    async execute(request: ProvisionUserRequest): Promise<ProvisionUserResponse> {
        const user = new User(request.email, request.displayName);
        try {
            // The single flush is the transaction. `uq_users_email` guards live emails.
            await this.em.persist(user).flush();
        } catch (error) {
            if (error instanceof UniqueConstraintViolationException) {
                throw new ConflictException("A live User already has this email");
            }
            throw error;
        }
        return { id: user.id };
    }
}
