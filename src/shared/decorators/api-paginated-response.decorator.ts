import { applyDecorators, type Type } from "@nestjs/common";
import { ApiExtraModels, ApiOkResponse, getSchemaPath } from "@nestjs/swagger";

export function ApiPaginatedResponse(item: Type): MethodDecorator & ClassDecorator {
    return applyDecorators(
        ApiExtraModels(item),
        ApiOkResponse({
            schema: {
                type: "object",
                required: ["total", "items"],
                properties: {
                    total: { type: "integer" },
                    items: { type: "array", items: { $ref: getSchemaPath(item) } },
                },
            },
        }),
    );
}
