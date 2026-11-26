import { z } from "zod";

export const ProvisionUserRequest = z.strictObject({
    email: z.email(),
    displayName: z.string().trim().min(1),
});

export type ProvisionUserRequest = z.infer<typeof ProvisionUserRequest>;
