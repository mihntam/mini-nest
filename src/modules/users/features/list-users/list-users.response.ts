import { ApiProperty } from "@nestjs/swagger";

export class UserItem {
    @ApiProperty({ format: "uuid" })
    readonly id!: string;

    @ApiProperty({ format: "email" })
    readonly email!: string;

    @ApiProperty()
    readonly displayName!: string;

    @ApiProperty({ type: Date })
    readonly createdAt!: Date;

    constructor(props: UserItem) {
        Object.assign(this, props);
    }
}
