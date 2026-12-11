import { MikroOrmModule } from "@mikro-orm/nestjs";
import { PostgreSqlDriver } from "@mikro-orm/postgresql";
import { Module, type OnApplicationBootstrap, StandardSchemaValidationPipe } from "@nestjs/common";
import { APP_PIPE } from "@nestjs/core";
import { CqrsModule } from "@nestjs/cqrs";
import { UsersModule } from "#modules/users/users.module.js";
import { BootMigrations } from "#shared/persistence/boot-migrations.js";
import { ormConfig } from "./mikro-orm.config.js";


const infrastructureModules = [
    MikroOrmModule.forRootAsync({
        driver: PostgreSqlDriver,
        useFactory: () => ({ ...ormConfig(), autoLoadEntities: true }),
    }),
    CqrsModule.forRoot(),
];

@Module({
    imports: [
        ...infrastructureModules,
        UsersModule,
    ],
    providers: [
        { provide: APP_PIPE, useClass: StandardSchemaValidationPipe },
        BootMigrations,
    ],
})
export class AppModule implements OnApplicationBootstrap {
    constructor(private readonly bootMigrations: BootMigrations) { }

    async onApplicationBootstrap(): Promise<void> {
        await this.bootMigrations.run();
    }
}
