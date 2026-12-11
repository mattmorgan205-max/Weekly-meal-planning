import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import path from "node:path";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const output = mkdtempSync(path.join(tmpdir(), "weekwise-recipe-review-"));
process.on("exit", () => rmSync(output, { recursive: true, force: true }));
// Resolve the same native image processor as the app from the isolated test build.
symlinkSync(path.join(root, "node_modules"), path.join(output, "node_modules"), "junction");
const suites = ["recipe-review", "recipe-verification", "basket-verification"];
const compile = spawnSync(path.join(root, "node_modules", ".bin", "tsc"), ["--ignoreConfig", "--target", "ES2022", "--module", "Node16", "--moduleResolution", "Node16", "--esModuleInterop", "--skipLibCheck", "--strict", "--types", "node", "--outDir", output, ...suites.map(name => "tests/" + name + ".test.ts")], { cwd: root, stdio: "inherit" });
if (compile.status !== 0) process.exit(compile.status ?? 1);
const result = spawnSync(process.execPath, ["--test", ...suites.map(name => path.join(output, "tests", name + ".test.js"))], { cwd: root, stdio: "inherit" });
process.exit(result.status ?? 1);
