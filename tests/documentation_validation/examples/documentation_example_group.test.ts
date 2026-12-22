import { describe, expect, test } from "@jest/globals";
import { DocumentationExampleGroup } from "documentation_validation/examples/documentation_example_group";
import { DocumentationLanguage, ExampleKind } from "documentation_validation/types";
import type { DocumentationExample, RuleDocumentationDocument } from "documentation_validation/types";
import { DocumentationValidationSession } from "src/core/support/documentation_validation_session";
import { NodePathAdapter } from "src/node_path_adapter";
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import { TestFixture } from "tests/core/test-fixture";
import { DocumentationExampleExecutorProbe } from "tests/documentation_validation/documentation_example_executor_probe";

describe("shared rule documentation", () => {
	test("accepts language-specific examples in one shared document", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const configuration = fixture.lint_configuration();
		const lint_runner = new DocumentationValidationSession(configuration, configuration, new NodePathAdapter());
		const examples: DocumentationExample[] = [
			{
				rule_id: "directory-max-source-subdirectories",
				language: DocumentationLanguage.TYPESCRIPT,
				kind: ExampleKind.BAD,
				index: 0,
				text: "",
				source_files: [],
			},
			{
				rule_id: "directory-max-source-subdirectories",
				language: DocumentationLanguage.PYTHON,
				kind: ExampleKind.BAD,
				index: 0,
				text: "",
				source_files: [],
			},
		];
		const document: RuleDocumentationDocument = {
			rule_id: "directory-max-source-subdirectories",
			file_path: "docs/rules/directory-max-source-subdirectories.md",
			text: "",
			line_count: 0,
			languages: [],
			examples: new Map([[ExampleKind.BAD, examples]]),
		};
		const group = new DocumentationExampleGroup({
			document,
			kind: ExampleKind.BAD,
			examples,
			lint_runner,
			executor: new DocumentationExampleExecutorProbe({ stdout: "", exit_code: 0 }),
			path_adapter: new NodePathAdapter(),
		});

		expect(group.languages()).toEqual([DocumentationLanguage.TYPESCRIPT, DocumentationLanguage.PYTHON]);
		expect(group.conflicts()).toEqual([]);
	});

	test("rejects an example in the wrong language-specific document", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const configuration = fixture.lint_configuration();
		const lint_runner = new DocumentationValidationSession(configuration, configuration, new NodePathAdapter());
		const example: DocumentationExample = {
			rule_id: "typescript-console-in-test",
			language: DocumentationLanguage.PYTHON,
			kind: ExampleKind.BAD,
			index: 0,
			text: "",
			source_files: [],
		};
		const document: RuleDocumentationDocument = {
			rule_id: "typescript-console-in-test",
			file_path: "docs/rules/typescript/console-in-test.md",
			text: "",
			line_count: 0,
			languages: [DocumentationLanguage.TYPESCRIPT],
			examples: new Map([[ExampleKind.BAD, [example]]]),
		};
		const group = new DocumentationExampleGroup({
			document,
			kind: ExampleKind.BAD,
			examples: [example],
			lint_runner,
			executor: new DocumentationExampleExecutorProbe({ stdout: "", exit_code: 0 }),
			path_adapter: new NodePathAdapter(),
		});

		const conflicts = group.conflicts();
		expect(conflicts.map((conflict) => conflict.passed)).toEqual([false]);
	});
});
