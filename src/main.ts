import { NestFactory } from "@nestjs/core";
import { type NestNodeApplication, NodeAdapter } from "@nestjs/platform-node";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { AppModule } from "./app.module.js";

function serveSwagger(app: NestNodeApplication): void {
    const config = new DocumentBuilder().setTitle("mini-nest").setVersion("0.0.1").build();
    SwaggerModule.setup("swagger", app, () => SwaggerModule.createDocument(app, config));
}

async function bootstrap() {
    const app = await NestFactory.create<NestNodeApplication>(AppModule, new NodeAdapter());

    serveSwagger(app);

    await app.listen(process.env["PORT"] ?? 3000);
}

await bootstrap();
