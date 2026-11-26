import { z } from "zod";

export const provisionUserRequestSchema = z.strictObject({
    email: z.email(),
    displayName: z.string().trim().min(1),
});

export type ProvisionUserRequest = z.output<typeof provisionUserRequestSchema>;
