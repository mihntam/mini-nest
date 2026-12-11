import { BaseEntity } from "../../../shared/kernel/base-entity.js";

export class User extends BaseEntity {
    email: string;
    displayName: string;

    constructor(email: string, displayName: string) {
        super();
        this.email = email.toLowerCase();
        this.displayName = displayName;
    }
}
