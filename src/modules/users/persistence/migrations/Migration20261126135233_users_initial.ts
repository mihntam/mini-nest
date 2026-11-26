import { Migration } from "@mikro-orm/migrations";

export class Migration20261126135233_users_initial extends Migration {
    override name = "Migration20261126135233_users_initial";

    override up(): void | Promise<void> {
        this.addSql(
            `create table "users" ("id" uuid not null, "created_at" timestamptz not null, "updated_at" timestamptz not null, "deleted_at" timestamptz null, "email" varchar(255) not null, "display_name" varchar(255) not null, primary key ("id"));`,
        );
        this.addSql(`create unique index "uq_users_email" on "users" ("email") where "deleted_at" is null;`);
    }

    override down(): void | Promise<void> {
        this.addSql(`drop table if exists "users" cascade;`);
    }
}
