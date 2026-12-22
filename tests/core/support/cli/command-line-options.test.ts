import { join } from "node:path";
import { describe, expect, test } from "@jest/globals";
import { CommandLineOptions } from "src/core/support/cli/command_line_options";
import { NodePathAdapter } from "src/node_path_adapter";
import { CommandLineOptionsProjectCliRunner } from "tests/core/support/cli/command_line_options_project_cli_runner";
import { CommandLineOptionsProjectFixture } from "tests/core/support/cli/command_line_options_project_fixture";
import { CommandLineOptionsProjectStateFactory } from "tests/core/support/cli/command_line_options_project_state_factory";

describe("command line options", () => {
	test("runs the CLI in memory with an ignored source directory and no review agent", async () => {
		const fixture_factory = new CommandLineOptionsProjectFixture(
			new CommandLineOptionsProjectStateFactory(),
			new CommandLineOptionsProjectCliRunner(),
		);
		const fixture = fixture_factory.create("export const INCLUDED_VALUE = true;\n");
		const ignored_directory = join(fixture.root, "src/core");
		const ignored_source = join(ignored_directory, "ignored.ts");
		const options_parser = new CommandLineOptions(
			["node", "cli", "--root", fixture.root, "--ignore-dir", ignored_directory],
			new NodePathAdapter(),
		);
		const observed = await fixture_factory.run_cli_ignoring_source(
			fixture,
			options_parser.value(),
			ignored_source,
			"export const INVALID_SOURCE = ;\n",
		);

		expect(observed).toEqual({
			review_failed: false,
			ignored_source_reported: false,
			report_written: true,
		});
	});

	test("parses the configured root, ignored directory, and review agent", () => {
		const options_parser = new CommandLineOptions(
			["node", "cli", "--root", "/virtual/project", "--ignore-dir", "src/generated", "--review-agent", "codex"],
			new NodePathAdapter(),
		);
		const options = options_parser.value();

		expect({
			root: options.project.root,
			ignored_directories: options.project.ignored_directories,
			review_agent: options.review.review_agent,
			cache_miss_usage: options.task.cache_miss_usage,
		}).toEqual({
			root: "/virtual/project",
			ignored_directories: ["src/generated"],
			review_agent: "codex",
			cache_miss_usage: 101,
		});
	});

	test("parses the cache miss usage threshold", () => {
		const parser = new CommandLineOptions(["node", "cli", "--cache-miss-usage", "10"], new NodePathAdapter());

		expect(parser.value().task.cache_miss_usage).toBe(10);
	});

	test.each(["", "-1", "1.5", "102", "invalid"])("rejects invalid --cache-miss-usage value %s", (value) => {
		let args = ["node", "cli", "--cache-miss-usage"];
		if (value.length > 0) {
			args = ["node", "cli", "--cache-miss-usage", value];
		}
		const options_parser = new CommandLineOptions(args, new NodePathAdapter());
		const result = options_parser.validated_options();

		expect({ valid: result.valid(), error_message: result.error_message() }).toEqual({
			valid: false,
			error_message: `Invalid --cache-miss-usage value: ${value}`,
		});
	});

	test("rejects the removed --policy option", () => {
		const parser = new CommandLineOptions(["node", "cli", "--policy", "all"], new NodePathAdapter());
		const result = parser.validated_options();
		expect({ valid: result.valid(), error_message: result.error_message() }).toEqual({
			valid: false,
			error_message: "--policy has been removed; all findings are always included.",
		});
	});

	test("rejects unknown CLI options instead of silently ignoring them", () => {
		const parser = new CommandLineOptions(["node", "cli", "--unsupported-option", "value"], new NodePathAdapter());
		const result = parser.validated_options();
		expect({ valid: result.valid(), error_message: result.error_message() }).toEqual({
			valid: false,
			error_message: "Unknown CLI option: --unsupported-option",
		});
	});

});
