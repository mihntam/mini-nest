import { UserSchema } from "./user.schema.js";

/** Every schema the Users context owns. Read by `mikro-orm.config.ts`. */
export const usersEntities = [UserSchema];
