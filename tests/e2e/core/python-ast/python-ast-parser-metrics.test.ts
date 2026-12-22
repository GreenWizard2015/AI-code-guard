import { describe, expect, test } from "@jest/globals";
import { PythonAstData } from "src/core/python-ast/python_ast_data";
import { CONTROL_FLOW_SOURCE } from "tests/core/constants/ast_analysis/constants";
import { PythonAstParserEndToEndFixture } from "tests/e2e/core/python-ast/python_ast_parser_end_to_end_fixture";

describe("Python AST callable and class metrics", () => {
	test("counts callable body lines independently from SLOC", () => {
		const fixture = new PythonAstParserEndToEndFixture();
		const python_ast_parser = new PythonAstData(fixture.options());

		const parsed = python_ast_parser.source_ast(
			[
				"def run_edit_flow(",
				"    editor: Editor,",
				"    input: Input,",
				") -> Result:",
				"    # Comments do not add callable SLOC.",
				"    return execute(editor, input)",
			].join("\n"),
		);

		expect(parsed.source.functions.map((function_node) => function_node.metrics)).toEqual([
			expect.objectContaining({ lines: 1, sloc: 2 }),
		]);
	});

	test("ignores callable docstrings in size metrics and statements", () => {
		const fixture = new PythonAstParserEndToEndFixture();
		const python_ast_parser = new PythonAstData(fixture.options());

		const parsed = python_ast_parser.source_ast(
			[
				"def documented():",
				'    """',
				"    This documentation must not affect callable metrics.",
				'    """',
				"    return 1",
			].join("\n"),
		);

		expect({
			metrics: parsed.source.functions.map((function_node) => function_node.metrics),
			statements: parsed.source.functions.map((function_node) => function_node.signature.statements),
		}).toEqual({
			metrics: [expect.objectContaining({ lines: 1, sloc: 2 })],
			statements: [[{ kind: "return", line: 4 }]],
		});
	});
	test("counts class body lines independently from its declaration", () => {
		const fixture = new PythonAstParserEndToEndFixture();
		const python_ast_parser = new PythonAstData(fixture.options());

		const parsed = python_ast_parser.source_ast(
			["class Service(", "    Base,", "):", "    def run(self) -> None:", "        execute()"].join("\n"),
		);

		expect(parsed.source.classes.map((class_node) => class_node.identity)).toEqual([
			expect.objectContaining({ lines: 2 }),
		]);
	});

	test("ignores class docstrings in class size metrics", () => {
		const fixture = new PythonAstParserEndToEndFixture();
		const python_ast_parser = new PythonAstData(fixture.options());

		const parsed = python_ast_parser.source_ast(
			[
				"class Service:",
				'    """',
				"    This documentation must not affect class metrics.",
				'    """',
				"    def run(self) -> None:",
				"        return None",
			].join("\n"),
		);

		expect(
			parsed.source.classes.map((class_node) => ({
				identity: class_node.identity,
				methods: class_node.structure.methods.map((method) => method.metrics),
			})),
		).toEqual([
			{
				identity: expect.objectContaining({ lines: 2, sloc: 3 }),
				methods: [expect.objectContaining({ lines: 1, sloc: 2 })],
			},
		]);
	});

	test("counts dataclass decorators and fields as four lines and four SLOC", () => {
		const fixture = new PythonAstParserEndToEndFixture();
		const python_ast_parser = new PythonAstData(fixture.options());

		const parsed = python_ast_parser.source_ast(
			[
				"@dataclass",
				"class PythonReferenceCollector:",
				"    tree: ast.Module",
				"    _state: PythonReferenceState = field(default_factory=PythonReferenceState)",
			].join("\n"),
		);

		expect(parsed.source.classes.map((class_node) => class_node.identity)).toEqual([
			expect.objectContaining({ lines: 4, sloc: 4 }),
		]);
	});
	test("counts nested control statements in callable SLOC", () => {
		const fixture = new PythonAstParserEndToEndFixture();
		const python_ast_parser = new PythonAstData(fixture.options());

		const parsed = python_ast_parser.source_ast(
			["def walk(items: list[str]) -> None:", "    for item in items:", "        if item:", "            return"].join(
				"\n",
			),
		);

		expect(parsed.source.functions.map((function_node) => function_node.metrics)).toEqual([
			expect.objectContaining({ sloc: 4 }),
		]);
	});

	test("counts a single call in each control-flow body as two SLOC", () => {
		const fixture = new PythonAstParserEndToEndFixture();
		const python_ast_parser = new PythonAstData(fixture.options());

		const parsed = python_ast_parser.source_ast(CONTROL_FLOW_SOURCE);

		const sloc_by_function = Object.fromEntries(
			parsed.source.functions.map((node, index) => [String(index), node.metrics.sloc]),
		);
		expect({ function_count: parsed.source.functions.length, sloc_by_function }).toEqual({
			function_count: 7,
			sloc_by_function: { "0": 3, "1": 3, "2": 3, "3": 3, "4": 3, "5": 4, "6": 4 },
		});
	});
});
