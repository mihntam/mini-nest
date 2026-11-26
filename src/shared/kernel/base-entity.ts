import { randomUUIDv7 } from "node:crypto";

export abstract class BaseEntity {
    readonly id: string = randomUUIDv7();
    createdAt: Date = new Date();
    updatedAt: Date = new Date();
    deletedAt: Date | null = null;
}
