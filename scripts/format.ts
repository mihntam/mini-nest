import { globSync, readFileSync, writeFileSync } from "node:fs";
import { parseSync, type Props } from "editorconfig";
import ts from "typescript";

type FileFormat = {
    settings: ts.FormatCodeSettings & { newLineCharacter: string; };
    trimTrailingWhitespace: boolean;
    insertFinalNewline: boolean;
    maxLineLength: number | undefined;
};

const sourceGlobs = ["src/**/*.ts", "test/**/*.ts", "scripts/**/*.ts", "*.ts"];
const excludedGlobs = ["**/migrations/**", "node_modules/**"];

function sourceFiles(): string[] {
    return globSync(sourceGlobs, { exclude: excludedGlobs }).sort();
}

function numberOr<T>(value: Props[string], fallback: T): number | T {
    return typeof value === "number" ? value : fallback;
}

function readFileFormat(path: string): FileFormat {
    const props = parseSync(path);
    const indentSize = numberOr(props.indent_size, 4);
    const newLineCharacter = props.end_of_line === "crlf" ? "\r\n" : "\n";
    return {
        settings: {
            ...ts.getDefaultFormatCodeSettings(newLineCharacter),
            newLineCharacter,
            indentSize,
            tabSize: numberOr(props.tab_width, indentSize),
            convertTabsToSpaces: props.indent_style !== "tab",
            semicolons: ts.SemicolonPreference.Insert,
        },
        trimTrailingWhitespace: props.trim_trailing_whitespace === true,
        insertFinalNewline: props.insert_final_newline === true,
        maxLineLength: numberOr(props["max_line_length"], undefined),
    };
}

function applyTypeScriptFormatting(path: string, text: string, settings: ts.FormatCodeSettings): string {
    const host: ts.LanguageServiceHost = {
        getCompilationSettings: () => ({}),
        getScriptFileNames: () => [path],
        getScriptVersion: () => "0",
        getScriptSnapshot: () => ts.ScriptSnapshot.fromString(text),
        getCurrentDirectory: () => process.cwd(),
        getDefaultLibFileName: ts.getDefaultLibFilePath,
        fileExists: (candidate) => candidate === path,
        readFile: (candidate) => (candidate === path ? text : undefined),
    };
    const service = ts.createLanguageService(host, undefined, ts.LanguageServiceMode.Syntactic);
    const edits = service.getFormattingEditsForDocument(path, settings);
    service.dispose();
    return applyEdits(text, edits);
}

function applyEdits(text: string, edits: readonly ts.TextChange[]): string {
    let result = "";
    let cursor = 0;
    for (const edit of [...edits].sort((a, b) => a.span.start - b.span.start)) {
        result += text.slice(cursor, edit.span.start) + edit.newText;
        cursor = edit.span.start + edit.span.length;
    }
    return result + text.slice(cursor);
}

function formatText(path: string, text: string, format: FileFormat): string {
    const eol = format.settings.newLineCharacter;
    let result = applyTypeScriptFormatting(path, text, format.settings);
    if (format.trimTrailingWhitespace) {
        result = result.replace(/[ \t]+$/gm, "");
    }
    if (format.insertFinalNewline && !result.endsWith(eol)) {
        result += eol;
    }
    return result;
}

function warnLongLines(path: string, text: string, maxLineLength: number | undefined): void {
    if (maxLineLength === undefined) {
        return;
    }
    text.split(/\r?\n/).forEach((line, index) => {
        if (line.length > maxLineLength) {
            console.warn(`warn: ${path}:${index + 1} is ${line.length} chars (max_line_length ${maxLineLength})`);
        }
    });
}

function run(check: boolean): number {
    let unformatted = 0;
    for (const path of sourceFiles()) {
        const format = readFileFormat(path);
        const text = readFileSync(path, "utf8");
        const formatted = formatText(path, text, format);
        if (check) {
            warnLongLines(path, formatted, format.maxLineLength);
        }
        if (formatted === text) {
            continue;
        }
        unformatted++;
        if (check) {
            console.log(`would reformat: ${path}`);
        } else {
            writeFileSync(path, formatted);
            console.log(`formatted: ${path}`);
        }
    }
    return unformatted;
}

const check = process.argv.includes("--check");
const unformatted = run(check);
process.exitCode = check && unformatted > 0 ? 1 : 0;
