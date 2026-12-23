import { describe, expect, test } from "@jest/globals";
import { TypeScriptExpressionIdentity } from "src/model/typescript/type_script_expression_identity";
import { JestTestCallbackIndex } from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/jest_test_callback_index";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import ts from "typescript";

describe("Jest expression token identity", () => {
	test("treats whitespace and comments as trivia", () => {
		const source_file = ts.createSourceFile(
			"tests/expression-trivia.test.ts",
			"const compact = invoke(1+2); const spaced = invoke(1 /* gap */ + 2);",
			ts.ScriptTarget.Latest,
			true,
			ts.ScriptKind.TS,
		);
		const adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = adapter_factory.dependencies();
		const expressions = source_file.statements
			.filter(ast_adapters.declarations.members.is_variable_statement)
			.flatMap((statement) => statement.declarationList.declarations)
			.flatMap((declaration) => {
				if (declaration.initializer === undefined) {
					return [];
				}
				return [declaration.initializer];
			});
		const first = expressions.at(0);
		const second = expressions.at(1);
		const identity = new TypeScriptExpressionIdentity(ast_adapters.source_inspection.source_text_scanner);
		let identical = false;
		if (first !== undefined && second !== undefined) {
			identical = identity.equal(first, second);
		}
		expect({
			expression_count: expressions.length,
			first_found: first !== undefined,
			second_found: second !== undefined,
			identical,
		}).toEqual({ expression_count: 2, first_found: true, second_found: true, identical: true });
	});

	test("distinguishes a changed operator", () => {
		const source_file = ts.createSourceFile(
			"tests/expression-operator.test.ts",
			"const compact = invoke(1+2); const changed = invoke(1-2);",
			ts.ScriptTarget.Latest,
			true,
			ts.ScriptKind.TS,
		);
		const adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = adapter_factory.dependencies();
		const expressions = source_file.statements
			.filter(ast_adapters.declarations.members.is_variable_statement)
			.flatMap((statement) => statement.declarationList.declarations)
			.flatMap((declaration) => {
				if (declaration.initializer === undefined) {
					return [];
				}
				return [declaration.initializer];
			});
		const first = expressions.at(0);
		const second = expressions.at(1);
		const identity = new TypeScriptExpressionIdentity(ast_adapters.source_inspection.source_text_scanner);
		let identical = false;
		if (first !== undefined && second !== undefined) {
			identical = identity.equal(first, second);
		}
		expect({
			expression_count: expressions.length,
			first_found: first !== undefined,
			second_found: second !== undefined,
			identical,
		}).toEqual({ expression_count: 2, first_found: true, second_found: true, identical: false });
	});

	test("distinguishes changed string content", () => {
		const source_file = ts.createSourceFile(
			"tests/expression-string.test.ts",
			'const changed = invoke("a b"); const compact = invoke("ab");',
			ts.ScriptTarget.Latest,
			true,
			ts.ScriptKind.TS,
		);
		const adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = adapter_factory.dependencies();
		const expressions = source_file.statements
			.filter(ast_adapters.declarations.members.is_variable_statement)
			.flatMap((statement) => statement.declarationList.declarations)
			.flatMap((declaration) => {
				if (declaration.initializer === undefined) {
					return [];
				}
				return [declaration.initializer];
			});
		const first = expressions.at(0);
		const second = expressions.at(1);
		const identity = new TypeScriptExpressionIdentity(ast_adapters.source_inspection.source_text_scanner);
		let identical = false;
		if (first !== undefined && second !== undefined) {
			identical = identity.equal(first, second);
		}
		expect({
			expression_count: expressions.length,
			first_found: first !== undefined,
			second_found: second !== undefined,
			identical,
		}).toEqual({ expression_count: 2, first_found: true, second_found: true, identical: false });
	});

	test("indexes Jest callback scope", () => {
		const source_file = ts.createSourceFile(
			"tests/callback-scope.test.ts",
			'test("example", () => { invoke(); });',
			ts.ScriptTarget.Latest,
			true,
			ts.ScriptKind.TS,
		);
		const adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = adapter_factory.dependencies();
		const matcher = {
			matches_framework_api: (expression: ts.Expression, api_names: ReadonlySet<string>): boolean =>
				ast_adapters.expressions.shape.is_identifier(expression) && api_names.has(expression.text),
		};
		const callback_index = new JestTestCallbackIndex(source_file, matcher, new Set(["test"]), {
			expressions: { shape: ast_adapters.expressions.shape },
			declarations: { callables: ast_adapters.declarations.callables },
			traversal: ast_adapters.compiler.traversal,
		});
		callback_index.collect();
		const statement = source_file.statements.find(ts.isExpressionStatement);
		let callback_indexed = false;
		if (statement !== undefined && ts.isCallExpression(statement.expression)) {
			const callback = statement.expression.arguments.at(1);
			if (callback !== undefined) {
				callback_indexed = callback_index.contains(callback);
			}
		}
		expect(callback_indexed).toBe(true);
	});
});
