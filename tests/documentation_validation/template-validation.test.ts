import { describe, expect, test } from "@jest/globals";
import { NodePathAdapter } from "src/node_path_adapter";
import { CliDocumentationValidation } from "documentation_validation/cli_documentation_validation";

import type {
	DocumentationExampleExecutorContract,
	DocumentationExampleLintContract,
} from "documentation_validation/types";
import { TYPESCRIPT_TEMPLATE_RUN_MARKDOWN } from "tests/documentation_validation/constants";
import { DocumentationProjectFixture } from "tests/documentation_validation/documentation_project_fixture";

describe("TypeScript documentation template handling", () => {
	test("expands templates before linting source files", () => {
		const fixture = new DocumentationProjectFixture("/virtual/template-run", {
			"docs/rules/typescript/empty-error-handler.md": TYPESCRIPT_TEMPLATE_RUN_MARKDOWN,
		});
		fixture.initialize_sources(new NodePathAdapter());
		const linted_source_texts: string[] = [];
		const lint_runner: DocumentationExampleLintContract = {
			lint: (_root, _source, _rule, source_files) => {
				linted_source_texts.push(...source_files.map((source_file) => source_file.text));
				return [];
			},
			with_worker: async (operation) => await operation(),
		};
		const executor: DocumentationExampleExecutorContract = {
			capture_output: () => ({ stdout: "first\nsecond\n", exit_code: 0 }),
		};
		const validation_runner = new CliDocumentationValidation(
			{
				root: fixture._root,
				rule_ids: ["empty-error-handler"],
				lint_runner,
				executor,
				source_io: fixture._source_io,
				path_adapter: new NodePathAdapter(),
			},
		);
		const validation = validation_runner.validate([]);
		const good_results = validation.results.filter(({ example }) => example.kind === "Good");

		expect({
			good_result_count: good_results.length,
			first: linted_source_texts.some((text) => text.includes('console.log("first");')),
			second: linted_source_texts.some((text) => text.includes('console.log("second");')),
			template: linted_source_texts.some((text) => text.includes("{{name}}")),
		}).toEqual({ good_result_count: 1, first: true, second: true, template: false });
	});

	test("records the expanded template paths and removes template directives", () => {
		const fixture = new DocumentationProjectFixture("/virtual/template-run", {
			"docs/rules/typescript/empty-error-handler.md": TYPESCRIPT_TEMPLATE_RUN_MARKDOWN,
		});
		fixture.initialize_sources(new NodePathAdapter());
		const linted_source_texts: string[] = [];
		const lint_runner: DocumentationExampleLintContract = {
			lint: (_root, _source, _rule, source_files) => {
				linted_source_texts.push(...source_files.map((source_file) => source_file.text));
				return [];
			},
			with_worker: async (operation) => await operation(),
		};
		const executor: DocumentationExampleExecutorContract = {
			capture_output: () => ({ stdout: "first\nsecond\n", exit_code: 0 }),
		};
		const validation_runner = new CliDocumentationValidation(
			{
				root: fixture._root,
				rule_ids: ["empty-error-handler"],
				lint_runner,
				executor,
				source_io: fixture._source_io,
				path_adapter: new NodePathAdapter(),
			},
		);
		const validation = validation_runner.validate([]);
		const good_result = validation.results.find(({ example: item }) => item.kind === "Good");
		let source_paths: string[] = [];
		if (good_result !== undefined) {
			source_paths = good_result.example.source_files.map((source_file) => source_file.path);
		}

		expect({
			paths: source_paths,
			expanded_lines: linted_source_texts.filter((text) => text.includes('console.log("{{name}}");')).length,
			contains_template_directive: linted_source_texts.some((text) => text.includes("{% for ")),
		}).toEqual({ paths: ["domain/output.ts", "cli.ts"], expanded_lines: 0, contains_template_directive: false });
	});
});
