import { MikroOrmModule } from "@mikro-orm/nestjs";
import { PgliteDriver } from "@mikro-orm/pglite";
import { Module, StandardSchemaValidationPipe } from "@nestjs/common";
import { APP_PIPE } from "@nestjs/core";
import { UsersModule } from "#modules/users/users.module";
import { appOrmConfig } from "./mikro-orm.config.js";

@Module({
    imports: [
        // `driver` keeps the factory from running at import time, so the data directory is read at boot.
        MikroOrmModule.forRootAsync({ driver: PgliteDriver, useFactory: appOrmConfig }),
        UsersModule,
    ],
    providers: [{ provide: APP_PIPE, useClass: StandardSchemaValidationPipe }],
})
export class AppModule {}
