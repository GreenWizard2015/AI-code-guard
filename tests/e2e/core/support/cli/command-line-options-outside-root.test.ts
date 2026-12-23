import { tmpdir } from "node:os";
import { join } from "node:path";
import "src/core/project-context/lint_project_context_creator";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "@jest/globals";
import { CommandLineOptions } from "src/core/support/cli/command_line_options";
import { NodePathAdapter } from "src/node_path_adapter";

import { OUTSIDE_PROJECT_MODULE_NAME } from "tests/core/constants";
import { OutsideRootModuleImportScenario } from "tests/core/support/outside_root_module_import_scenario";

describe("command line options", () => {
	test("loads lint configuration outside the repository without a child process", async () => {
		const project_root = fileURLToPath(new URL("../../../../../", import.meta.url));
		const configuration_path = join(project_root, "src/core/lint_run_configuration.ts");
		const options_parser = new CommandLineOptions(["node", "cli", "--root", tmpdir()], new NodePathAdapter());
		const options = options_parser.value();
		const tsx_api_path = join(project_root, "node_modules/tsx/dist/esm/api/index.mjs");
		const scenario = new OutsideRootModuleImportScenario(
			configuration_path,
			tsx_api_path,
			join(project_root, "tsconfig.json"),
		);
		const load_result = await scenario.load(options.project.root, OUTSIDE_PROJECT_MODULE_NAME);
		expect(load_result).toBe("loaded");
	});
	test("loads the CLI application from outside the repository without a child process", async () => {
		const project_root = fileURLToPath(new URL("../../../../../", import.meta.url));
		const application_path = join(project_root, "src/core/cli_application.ts");
		const parser = new CommandLineOptions(["node", "cli", "--root", tmpdir()], new NodePathAdapter());
		const options = parser.value();
		const tsx_api_path = join(project_root, "node_modules/tsx/dist/esm/api/index.mjs");
		const scenario = new OutsideRootModuleImportScenario(
			application_path,
			tsx_api_path,
			join(project_root, "tsconfig.json"),
		);

		expect(await scenario.load(options.project.root, OUTSIDE_PROJECT_MODULE_NAME)).toBe("loaded");
	});
});
