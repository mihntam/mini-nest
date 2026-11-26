import { randomUUIDv7 } from "node:crypto";

/** Identity and audit fields shared by every entity. The id exists before the entity is persisted. */
export abstract class BaseEntity {
    readonly id: string = randomUUIDv7();
    createdAt: Date = new Date();
    updatedAt: Date = new Date();
    deletedAt: Date | null = null;
}
