import { MikroOrmModule } from "@mikro-orm/nestjs";
import { PgliteDriver } from "@mikro-orm/pglite";
import { Module, StandardSchemaValidationPipe } from "@nestjs/common";
import { APP_PIPE } from "@nestjs/core";
import { CqrsModule } from "@nestjs/cqrs";
import { UsersModule } from "#modules/users/users.module.js";
import { appOrmConfig } from "./mikro-orm.config.js";


const infrastructureModules = [
    MikroOrmModule.forRootAsync({ driver: PgliteDriver, useFactory: appOrmConfig }),
    CqrsModule.forRoot(),
];

@Module({
    imports: [
        ...infrastructureModules,
        UsersModule,
    ],
    providers: [{ provide: APP_PIPE, useClass: StandardSchemaValidationPipe }],
})
export class AppModule { }
