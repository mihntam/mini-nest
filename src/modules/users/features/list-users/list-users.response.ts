import { ApiProperty } from "@nestjs/swagger";

export class UsersItem {
    @ApiProperty({ format: "uuid" })
    readonly id!: string;

    @ApiProperty({ format: "email" })
    readonly email!: string;

    @ApiProperty()
    readonly displayName!: string;

    @ApiProperty({ type: Date })
    readonly createdAt!: Date;

    constructor(props: UsersItem) {
        Object.assign(this, props);
    }
}
