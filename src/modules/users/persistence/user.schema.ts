import { EntitySchema } from "@mikro-orm/core";
import type { BaseEntity } from "../../../shared/kernel/base-entity.js";
import { BaseEntitySchema } from "../../../shared/persistence/base.schema.js";
import { User } from "../domain/user.js";

export const UserSchema = new EntitySchema<User, BaseEntity>({
    class: User,
    extends: BaseEntitySchema,
    tableName: "users",
    properties: {
        email: { type: "string" },
        displayName: { type: "string" },
    },
    // Live Users only, so a Deleted User's email can be provisioned again.
    uniques: [{ name: "uq_users_email", properties: ["email"], where: { deletedAt: null } }],
});
