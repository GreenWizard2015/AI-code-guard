import "src/core/project-context/lint_project_context_creator";

import { describe, expect, test } from "@jest/globals";
import { PythonAstData } from "src/core/python-ast/python_ast_data";
import { LintStageTimer } from "src/lint_stage_timer";
import { PYTHON_CALLABLE_SOURCE } from "tests/core/constants/ast_analysis/constants";
import { PythonAstParserEndToEndFixture } from "tests/e2e/core/python-ast/python_ast_parser_end_to_end_fixture";

describe("Python AST parser results", () => {
	test("parses multiple source texts through one batch bridge request", () => {
		const fixture = new PythonAstParserEndToEndFixture();
		const python_ast_parser = new PythonAstData(fixture.options());

		const parsed = python_ast_parser.batch_ast({
			texts: ["class First:\n    pass\n", "def second():\n    pass\n"],
			stage_timer: new LintStageTimer(),
			stage_prefix: "python-bridge",
			files: [],
			repo_root: "",
		});

		expect(
			parsed.map((item) => ({
				classes: item.source.classes.map((node) => node.identity.name),
				functions: item.source.functions.map((node) => node.identity.name),
			})),
		).toEqual([
			{ classes: ["First"], functions: [] },
			{ classes: [], functions: ["second"] },
		]);
	});
	test("extracts classes, methods, async functions, and argument counts", () => {
		const fixture = new PythonAstParserEndToEndFixture();
		const python_ast_parser = new PythonAstData(fixture.options());

		const parsed = python_ast_parser.source_ast(PYTHON_CALLABLE_SOURCE);

		expect({
			language: parsed.source.language,
			classes: parsed.source.classes.map((node) => node.identity.name),
			methods: parsed.source.classes.map((class_node) =>
				class_node.structure.methods.map((node) => [node.identity.name, node.metrics.argument_count]),
			),
			sloc: parsed.source.classes.map((class_node) => class_node.identity.sloc),
			lines: parsed.source.classes.map((class_node) => class_node.identity.lines),
			argument_uses: parsed.source.classes.flatMap((class_node) =>
				class_node.structure.methods.flatMap((method) => method.signature.argument_uses),
			),
		}).toEqual({
			language: "python",
			classes: ["Service"],
			methods: [
				[
					["__init__", 2],
					["run", 3],
				],
			],
			sloc: [5],
			lines: [5],
			argument_uses: expect.arrayContaining([expect.objectContaining({ name: "first", count: 4 })]),
		});
	});

	test("extracts functions and callable metrics", () => {
		const fixture = new PythonAstParserEndToEndFixture();
		const python_ast_parser = new PythonAstData(fixture.options());
		const parsed = python_ast_parser.source_ast(PYTHON_CALLABLE_SOURCE);
		expect({
			functions: parsed.source.functions.map((node) => [node.identity.name, node.metrics.argument_count]),
			methods_have_characters: parsed.source.classes
				.flatMap((node) => node.structure.methods)
				.every((node) => node.metrics.characters > 0),
			functions_have_characters: parsed.source.functions.every((node) => node.metrics.characters > 0),
			parse_issues: parsed.source.parse_issues,
		}).toEqual({
			functions: [
				["build", 2],
				["load", 2],
			],
			methods_have_characters: true,
			functions_have_characters: true,
			parse_issues: [],
		});
	});

	test("preserves generic argument annotations", () => {
		const fixture = new PythonAstParserEndToEndFixture();
		const python_ast_parser = new PythonAstData(fixture.options());

		const parsed = python_ast_parser.source_ast(
			[
				"class Result:",
				"    pass",
				"",
				"def collect(items: list[Result], fallback: Result, limit: int):",
				"    return items, fallback, limit",
			].join("\n"),
		);

		const arguments_by_name = Object.fromEntries(
			parsed.source.functions
				.flatMap((function_node) => function_node.signature.typed_arguments)
				.map((argument) => [argument.name, { type: argument.type, kind: argument.kind }]),
		);
		expect(arguments_by_name).toEqual({
			items: { type: "list[Result]", kind: "generic" },
			fallback: { type: "Result", kind: "named" },
			limit: { type: "int", kind: "basic" },
		});
	});

	test("collects import aliases for reference normalization", () => {
		const fixture = new PythonAstParserEndToEndFixture();
		const python_ast_parser = new PythonAstData(fixture.options());

		const parsed = python_ast_parser.source_ast(
			[
				"from model import RequestData as RequestAlias",
				"import package as package_alias",
				"",
				"def read(value: RequestAlias):",
				"    return value",
			].join("\n"),
		);

		expect(parsed.references.reference_aliases).toEqual([
			{ name: "RequestAlias", target: "RequestData" },
			{ name: "package_alias", target: "package" },
		]);
	});
	test("returns syntax errors as parse diagnostics", () => {
		const fixture = new PythonAstParserEndToEndFixture();
		const python_ast_parser = new PythonAstData(fixture.options());

		const parsed = python_ast_parser.source_ast("def broken(:\n    pass\n");

		expect({
			classes: parsed.source.classes,
			functions: parsed.source.functions,
			issue_count: parsed.source.parse_issues.length,
			issues: parsed.source.parse_issues.map((issue) => ({
				line: issue.line,
				has_message: issue.message.length > 0,
			})),
			module_constant_spans: parsed.module_declarations.module_constant_spans,
			module_type_spans: parsed.module_declarations.module_type_spans,
			module_protocol_spans: parsed.module_declarations.module_protocol_spans,
			module_instances: parsed.control_flow.module_instances,
			type_members: parsed.references.type_members,
		}).toEqual({
			classes: [],
			functions: [],
			issue_count: 1,
			issues: [{ line: 0, has_message: true }],
			module_constant_spans: [],
			module_type_spans: [],
			module_protocol_spans: [],
			module_instances: [],
			type_members: new Map(),
		});
	});

	test("recognizes documented annotation-only classes as type contracts", () => {
		const fixture = new PythonAstParserEndToEndFixture();
		const python_ast_parser = new PythonAstData(fixture.options());

		const parsed = python_ast_parser.source_ast(
			["class Payload:", '    """External payload shape."""', "    value: str"].join("\n"),
		);

		expect(parsed.source.classes.map((class_node) => class_node.classification.type_contract)).toEqual([true]);
	});
});
