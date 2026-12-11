import { Command } from "@nestjs/cqrs";
import { z } from "zod";

import type { ProvisionUserResponse } from "./provision-user.response.js";

export const provisionUserPayloadSchema = z.strictObject({
    email: z.email().max(255),
    displayName: z.string().trim().min(1).max(255),
});

export type ProvisionUserPayload = z.output<typeof provisionUserPayloadSchema>;

export class ProvisionUserCommand extends Command<ProvisionUserResponse> {
    constructor(readonly payload: ProvisionUserPayload) {
        super();
    }
}
