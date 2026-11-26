import { EntityManager, MikroORM } from "@mikro-orm/pglite";
import { type NestNodeApplication, NodeAdapter } from "@nestjs/platform-node";
import { Test } from "@nestjs/testing";
import { AppModule } from "../../src/app.module.js";
import { moduleOrmConfigs } from "../../src/mikro-orm.config.js";

export interface TestApp {
    app: NestNodeApplication;
    /** Global EntityManager. Call `em.fork()` to seed or read outside a request. */
    em: EntityManager;
    close(): Promise<void>;
}

/**
 * Boots the real `AppModule` on a fresh in-memory PGlite database (`PGLITE_DATA_DIR=memory://`,
 * set by `vitest.config.e2e.ts`) and applies every module's real migrations. Call once per test file.
 */
export async function createTestApp(): Promise<TestApp> {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    const app = moduleRef.createNestApplication<NestNodeApplication>(new NodeAdapter());
    await app.init();

    // Run each module's migrations through its own config, on the app's PGlite instance.
    const pglite = await app.get(MikroORM).driver.getConnection().getNativeClient();
    for (const config of moduleOrmConfigs) {
        const migrationOrm = await MikroORM.init({ ...config, driverOptions: { pglite } });
        await migrationOrm.migrator.up();
        await migrationOrm.close();
    }

    return { app, em: app.get(EntityManager), close: () => app.close() };
}
