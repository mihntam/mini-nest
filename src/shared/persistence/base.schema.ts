import { EntitySchema } from "@mikro-orm/core";
import { BaseEntity } from "../kernel/base-entity.js";

/**
 * Abstract mapping for `BaseEntity`. Child schemas `extends` it: their table gets these columns,
 * no table is created for the base, and the `softDelete` filter is inherited.
 * Must be registered in every ORM entity list.
 */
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

/** Find options that include Deleted rows: `em.find(User, {}, withDeleted)`. */
export const withDeleted = { filters: { softDelete: false } } as const;
