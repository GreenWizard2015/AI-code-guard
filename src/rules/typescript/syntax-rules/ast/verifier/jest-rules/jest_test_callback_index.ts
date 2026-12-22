import type {
	JestFrameworkApiMatcherContract,
	JestTestCallbackIndexAdapters,
	JestTestCallbackIndexContract,
} from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/types";
import type { TypeScriptAstCallableDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _Jest callback indexing_, _test callback membership_. **/
export class JestTestCallbackIndex implements JestTestCallbackIndexContract {
	private readonly _source_file: ts.SourceFile;
	private readonly _framework_api_matcher: JestFrameworkApiMatcherContract;
	private readonly _test_names: Set<string>;
	private readonly _test_callbacks: WeakSet<ts.Node>;
	private readonly _ast_adapters: JestTestCallbackIndexAdapters;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _declaration_callables: TypeScriptAstCallableDeclarationAdapterProtocol;

	/** Responsibilities: _test callback index construction_. **/
	public constructor(
		source_file: ts.SourceFile,
		framework_api_matcher: JestFrameworkApiMatcherContract,
		test_names: Set<string>,
		ast_adapters: JestTestCallbackIndexAdapters,
	) {
		this._source_file = source_file;
		this._framework_api_matcher = framework_api_matcher;
		this._test_names = test_names;
		this._test_callbacks = new WeakSet<ts.Node>();
		this._ast_adapters = ast_adapters;
		this._expression_shape = ast_adapters.expressions.shape;
		this._declaration_callables = ast_adapters.declarations.callables;
	}

	/** Responsibilities: _test callback inventory_. **/
	public collect(): void {
		const visit = (node: ts.Node): void => {
			if (this._expression_shape.is_call_expression(node)) {
				const is_test_call = this._framework_api_matcher.matches_framework_api(node.expression, this._test_names);
				if (is_test_call) {
					for (const argument of node.arguments) {
						const is_arrow_callback = this._declaration_callables.is_arrow_function(argument);
						const is_function_callback = this._declaration_callables.is_function_expression(argument);
						if (is_arrow_callback || is_function_callback) {
							this._test_callbacks.add(argument);
						}
					}
				}
			}
			this._ast_adapters.traversal.for_each_child(node, visit);
		};
		visit(this._source_file);
	}

	/** Responsibilities: _test callback scope lookup_. **/
	public contains(node: ts.Node): boolean {
		let current: ts.Node | undefined = node;
		while (current !== undefined) {
			if (this._test_callbacks.has(current)) {
				return true;
			}
			current = current.parent;
		}
		return false;
	}
}
