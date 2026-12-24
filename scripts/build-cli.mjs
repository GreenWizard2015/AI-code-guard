import { chmod, mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const project_root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

await build({
	absWorkingDir: project_root,
	entryPoints: [resolve(project_root, "src/core/cli.ts")],
	outfile: resolve(project_root, "dist/cli.mjs"),
	bundle: true,
	minifySyntax: true,
	platform: "node",
	format: "esm",
	target: "node20",
	external: ["typescript"],
	logLevel: "info",
});

await build({
	absWorkingDir: project_root,
	entryPoints: [resolve(project_root, "src/linting/orchestration/runtime/file_linting/type_script_worker_entry.ts")],
	outfile: resolve(project_root, "dist/typescript_file_worker_entry.mjs"),
	bundle: true,
	platform: "node",
	format: "esm",
	target: "node20",
	external: ["typescript"],
	logLevel: "info",
});

const launcher_directory = resolve(project_root, "bin");
const launcher_path = resolve(launcher_directory, "ai-code-guard.mjs");
const launcher_source = [
	"#!/usr/bin/env node",
	"",
	'import { realpathSync } from "node:fs";',
	'import { dirname, resolve } from "node:path";',
	'import { fileURLToPath, pathToFileURL } from "node:url";',
	"",
	"const launcher_path = realpathSync(fileURLToPath(import.meta.url));",
	'const bundle_path = resolve(dirname(launcher_path), "../dist/cli.mjs");',
	"process.argv[1] = bundle_path;",
	"await import(pathToFileURL(bundle_path).href);",
	"",
].join("\n");

await mkdir(launcher_directory, { recursive: true });
await writeFile(launcher_path, launcher_source, "utf8");
await chmod(launcher_path, 0o755);
