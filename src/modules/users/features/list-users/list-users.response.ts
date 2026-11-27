import { ApiProperty } from "@nestjs/swagger";

export class ListUsersItem {
    @ApiProperty({ format: "uuid" })
    readonly id!: string;

    @ApiProperty({ format: "email" })
    readonly email!: string;

    @ApiProperty()
    readonly displayName!: string;

    @ApiProperty({ type: Date })
    readonly createdAt!: Date;

    constructor(props: ListUsersItem) {
        Object.assign(this, props);
    }
}
