import { MikroORM } from "@mikro-orm/postgresql";
import { NodeAdapter, type NestNodeApplication } from "@nestjs/platform-node";
import { Test } from "@nestjs/testing";
import supertest from "supertest";
import { AppModule } from "../src/app.module.js";

export let app: NestNodeApplication;
export let request: ReturnType<typeof supertest>;

beforeAll(async () => {
    const moduleRef = await Test
        .createTestingModule({
            imports: [AppModule]
        })
        .compile();

    app = moduleRef.createNestApplication<NestNodeApplication>(new NodeAdapter());

    await app.init();

    request = supertest(app.getHttpServer());
});

beforeEach(async () => {
    await app.get(MikroORM).schema.clear();
});

afterAll(async () => {
    await app.close();
});
