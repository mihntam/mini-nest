import { PostgreSqlContainer } from "@testcontainers/postgresql";

export default async function setup(): Promise<() => Promise<void>> {
    const container = await new PostgreSqlContainer("postgres:19-alpine")
        .withStartupTimeout(50_000)
        .start();

    process.env["DATABASE_URL"] = container.getConnectionUri();

    return async () => {
        await container.stop();
    };
}
