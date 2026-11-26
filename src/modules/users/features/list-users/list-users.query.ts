import { z } from "zod";

/** `GET /users` paging. Invalid values are rejected (400), never clamped. */
export const listUsersQuerySchema = z.object({
    limit: z.coerce.number().int().min(1).max(100).default(20),
    offset: z.coerce.number().int().min(0).default(0),
});

export type ListUsersQuery = z.output<typeof listUsersQuerySchema>;
