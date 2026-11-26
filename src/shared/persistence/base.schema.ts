import { EntitySchema } from "@mikro-orm/core";
import { BaseEntity } from "../kernel/base-entity.js";

export const BaseEntitySchema = new EntitySchema<BaseEntity>({
    class: BaseEntity,
    abstract: true,
    properties: {
        id: { type: "uuid", primary: true },
        createdAt: { type: "datetime" },
        updatedAt: { type: "datetime", onUpdate: () => new Date() },
        deletedAt: { type: "datetime", nullable: true },
    },
    filters: {
        softDelete: { name: "softDelete", cond: { deletedAt: null }, default: true },
    },
});

export const withDeleted = { filters: { softDelete: false } } as const;
