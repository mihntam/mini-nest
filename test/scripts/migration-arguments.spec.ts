import { parseMigrationArguments } from "../../scripts/migration-arguments.js";

const folder = "src/modules/users/persistence/migrations";

describe("parseMigrationArguments", () => {
    it("accepts a module migrations folder and a name prefixed with the module", () => {
        expect(parseMigrationArguments(["--path", folder, "-n", "users_add_phone"])).toEqual({
            ok: true,
            path: folder,
            name: "users_add_phone",
        });
    });

    it("normalises the path before matching", () => {
        const result = parseMigrationArguments(["--path", `./${folder}/`, "-n", "users_add_phone"]);
        expect(result).toEqual({ ok: true, path: folder, name: "users_add_phone" });
    });

    it("accepts a module name with digits and dashes", () => {
        const path = "src/modules/order-items2/persistence/migrations";
        expect(parseMigrationArguments(["--path", path, "-n", "order-items2_init"]).ok).toBeTruthy();
    });

    it.each([
        ["a missing path", ["-n", "users_x"]],
        ["a path outside src/modules", ["--path", "src/migrations", "-n", "users_x"]],
        ["a path to another folder of a module", ["--path", "src/modules/users/persistence", "-n", "users_x"]],
        ["a path that escapes through ..", ["--path", "src/modules/users/../../../x/persistence/migrations", "-n", "users_x"]],
        ["a missing name", ["--path", folder]],
        ["a name without the module prefix", ["--path", folder, "-n", "add_phone"]],
        ["a name that is only the prefix", ["--path", folder, "-n", "users_"]],
        ["a name of another module", ["--path", folder, "-n", "orders_x"]],
    ])("rejects %s with the expected form", (_label, argv) => {
        const result = parseMigrationArguments(argv);
        expect(result.ok).toBeFalsy();
        if (!result.ok) {
            expect(result.message).toContain("--path src/modules/<module>/persistence/migrations -n <module>_<label>");
        }
    });
});
