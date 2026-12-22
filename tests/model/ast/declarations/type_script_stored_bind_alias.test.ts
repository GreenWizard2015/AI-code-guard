import { describe, expect, test } from "@jest/globals";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { TypeScriptStoredAliasDeclarationIndex } from "src/model/ast/declarations/type_script_stored_alias_declaration_index";
import { TypeScriptStoredBindAlias } from "src/model/ast/declarations/type_script_stored_bind_alias";
import { NodePathAdapter } from "src/node_path_adapter";
import { TypeScriptExpressionNames } from "src/parser/type_script_expression_names";
import { TypeScriptObjectAliasDeclarationIndex } from "src/parser/typescript-aliases/type_script_object_alias_declaration_index";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { TypeScriptMemberAliases } from "src/type_script_member_aliases";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";
import ts from "typescript";

describe("TypeScript stored bind aliases", () => {
	test("recognizes a stored bind alias for a parsed source file", () => {
		const declaration_index_adapter_factory = new TypeScriptAstAdapters();
		const adapter_fixture = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters = adapter_fixture.adapters();
		const source = ts.createSourceFile(
			"sample.ts",
			"const bound = target.bind;\nbound.call(target);",
			ts.ScriptTarget.Latest,
			true,
		);
		const calls = source.statements
			.filter(ts.isExpressionStatement)
			.map((statement) => statement.expression)
			.filter(ts.isCallExpression);
		const ast_adapters = project_context_adapters.typescript_ast_adapters;
		const rule = new TypeScriptStoredBindAlias(
			new TypeScriptStoredAliasDeclarationIndex({
				expressions: ast_adapters.expressions,
				declarations: ast_adapters.declarations,
				traversal: ast_adapters.compiler.traversal,
			}),
			ast_adapters,
		);
		const member_aliases = new TypeScriptMemberAliases(
			"bind",
			() => "",
			new TypeScriptObjectAliasDeclarationIndex(declaration_index_adapter_factory.dependencies()),
			new TypeScriptExpressionNames(),
			ast_adapters.expressions,
		);
		const results = calls.map((call) => rule.matches(call, call.expression, member_aliases, () => ""));
		const repeated_results = calls.map((call) => rule.matches(call, call.expression, member_aliases, () => ""));

		expect({ results, repeated_results }).toEqual({ results: [true], repeated_results: [true] });
	});

	test("does not classify an unrelated stored member as bind", () => {
		const declaration_index_adapter_factory = new TypeScriptAstAdapters();
		const adapter_fixture = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters = adapter_fixture.adapters();
		const source = ts.createSourceFile(
			"sample.ts",
			"const stored = target.execute;\nstored.call(target);",
			ts.ScriptTarget.Latest,
			true,
		);
		const calls = source.statements
			.filter(ts.isExpressionStatement)
			.map((statement) => statement.expression)
			.filter(ts.isCallExpression);
		const ast_adapters = project_context_adapters.typescript_ast_adapters;
		const rule = new TypeScriptStoredBindAlias(
			new TypeScriptStoredAliasDeclarationIndex({
				expressions: ast_adapters.expressions,
				declarations: ast_adapters.declarations,
				traversal: ast_adapters.compiler.traversal,
			}),
			ast_adapters,
		);
		const member_aliases = new TypeScriptMemberAliases(
			"bind",
			() => "",
			new TypeScriptObjectAliasDeclarationIndex(declaration_index_adapter_factory.dependencies()),
			new TypeScriptExpressionNames(),
			ast_adapters.expressions,
		);
		const results = calls.map((call) => rule.matches(call, call.expression, member_aliases, () => ""));

		expect(results).toEqual([false]);
	});
});
