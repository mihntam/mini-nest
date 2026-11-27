import { NestFactory } from "@nestjs/core";
import { type NestNodeApplication, NodeAdapter } from "@nestjs/platform-node";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { AppModule } from "./app.module.js";


async function bootstrap() {
    const app = await NestFactory.create<NestNodeApplication>(AppModule, new NodeAdapter());

    const config = new DocumentBuilder()
        .setTitle("mini-nest")
        .setVersion("0.0.1")
        .build();

    SwaggerModule.setup(
        "/swagger",
        app,
        () => SwaggerModule.createDocument(app, config),
        {
            jsonDocumentUrl: "/swagger/json",
        });

    await app.listen(process.env["PORT"] ?? 3000);

    console.log(`Swagger documentation available at: http://localhost:${process.env["PORT"] ?? 3000}/swagger`);
}

await bootstrap();
