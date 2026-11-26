import { EntityManager, MikroORM } from "@mikro-orm/pglite";
import { type NestNodeApplication, NodeAdapter } from "@nestjs/platform-node";
import { Test } from "@nestjs/testing";
import { AppModule } from "../../src/app.module.js";
import { moduleOrmConfigs } from "../../src/mikro-orm.config.js";

export type TestApp = {
    app: NestNodeApplication;
    em: EntityManager;
    close(): Promise<void>;
};

export async function createTestApp(): Promise<TestApp> {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    const app = moduleRef.createNestApplication<NestNodeApplication>(new NodeAdapter());
    await app.init();

    const pglite = await app.get(MikroORM).driver.getConnection().getNativeClient();
    for (const config of moduleOrmConfigs) {
        const migrationOrm = await MikroORM.init({ ...config, driverOptions: { pglite } });
        await migrationOrm.migrator.up();
        await migrationOrm.close();
    }

    return { app, em: app.get(EntityManager), close: () => app.close() };
}
