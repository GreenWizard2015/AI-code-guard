import { TestFixtureCallbackUsage } from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/production-usage/test_fixture_callback_usage";
import type {
	JestProductionBehaviorAstAdapters,
	ProductionImportIndexContract,
	TestCallbackContext,
	TestFixtureCallbackUsageContract,
} from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/production-usage/types";
import type { TypeScriptAstTraversalAdapterProtocol } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstCallableDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _production call classification_, _production behavior traversal_. **/
export class ProductionUsageScanner {
	private readonly _imports: ProductionImportIndexContract;
	private readonly _fixture_callback: TestFixtureCallbackUsageContract;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _callable_declarations: TypeScriptAstCallableDeclarationAdapterProtocol;
	private readonly _traversal: TypeScriptAstTraversalAdapterProtocol;

	/** Responsibilities: _callback execution classification_. **/
	private callback_invocation(function_node: ts.SignatureDeclaration): boolean {
		const parent = function_node.parent;
		if (!this._expression_shape.is_call_expression(parent)) {
			return false;
		}
		if (parent.expression === function_node) {
			return true;
		}
		return parent.arguments.some((argument) => argument === function_node);
	}

	/** Responsibilities: _production constructor lookup_. **/
	private production_constructor(expression: ts.Expression): boolean {
		if (this._imports.imported_receiver(expression)) {
			return true;
		}
		return this._imports.namespace_receiver(expression);
	}

	/** Responsibilities: _production behavior classification_. **/
	private production_behavior(node: ts.Node, root: boolean): boolean {
		if (!root) {
			if (this._callable_declarations.is_function_like(node)) {
				if (!this.callback_invocation(node)) {
					return false;
				}
			}
		}
		if (this._expression_shape.is_call_expression(node)) {
			return this.production_call(node);
		}
		if (this._expression_shape.is_new_expression(node)) {
			return this.production_constructor(node.expression);
		}
		return false;
	}

	/** Responsibilities: _production behavior traversal_. **/
	private node_uses_import(node: ts.Node, root: boolean): boolean {
		if (this.production_behavior(node, root)) {
			return true;
		}
		let found = false;
		this._traversal.for_each_child(node, (child) => {
			if (!found) {
				found = this.node_uses_import(child, false);
			}
		});
		return found;
	}

	/** Responsibilities: _production usage scanner setup_. **/
	public constructor(
		source_file: ts.SourceFile,
		imports: ProductionImportIndexContract,
		fixture_imports: ReadonlySet<string>,
		context: TestCallbackContext,
		ast_adapters: JestProductionBehaviorAstAdapters,
	) {
		this._imports = imports;
		this._expression_shape = ast_adapters.expressions.shape;
		this._callable_declarations = ast_adapters.declarations.callables;
		this._traversal = ast_adapters.traversal;
		this._fixture_callback = new TestFixtureCallbackUsage({ source_file, fixture_imports, context, ast_adapters });
	}

	/** Responsibilities: _production invocation lookup_. **/
	public production_call(candidate: ts.CallExpression): boolean {
		if (this.production_constructor(candidate.expression)) {
			return true;
		}
		return this._fixture_callback.lint_call(candidate);
	}

	/** Responsibilities: _production behavior detection_. **/
	public uses(body: ts.Node): boolean {
		return this.node_uses_import(body, true);
	}
}
