import { ApiProperty } from "@nestjs/swagger";

export class ProvisionUserResponse {
    @ApiProperty({ format: "uuid" })
    readonly id!: string;

    constructor(props: ProvisionUserResponse) {
        Object.assign(this, props);
    }
}
