import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { FakeObjectTestFixture } from "tests/linting/test-support/fake_object_test_fixture";
import ts from "typescript";

/** Responsibilities: _fake object return scenarios_, _AST adapter access_. **/
export class FakeObjectReturnAnalysisTestFixture {
	private readonly _fake_object_fixture: FakeObjectTestFixture;

	/** Responsibilities: _return analysis fixture initialization_. **/
	public constructor(fake_object_fixture: FakeObjectTestFixture) {
		this._fake_object_fixture = fake_object_fixture;
	}

	/** Responsibilities: _AST adapter access_. **/
	public ast_adapters(): TypeScriptAstAdapterDependencies {
		return this._fake_object_fixture.ast_adapters();
	}

	/** Responsibilities: _object literal extraction_. **/
	public object_literal(source_text: string): ts.ObjectLiteralExpression {
		const source_file = ts.createSourceFile("fake-object-return.ts", source_text, ts.ScriptTarget.Latest, true);
		let result: ts.ObjectLiteralExpression | undefined;
		const visit = (node: ts.Node): void => {
			if (result !== undefined) {
				return;
			}
			if (ts.isObjectLiteralExpression(node)) {
				result = node;
				return;
			}
			ts.forEachChild(node, visit);
		};
		visit(source_file);
		if (result !== undefined) {
			return result;
		}
		return ts.factory.createObjectLiteralExpression();
	}
}
