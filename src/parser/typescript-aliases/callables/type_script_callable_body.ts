import {
	CALLABLE_BODY_KIND_DECLARATION,
	CALLABLE_BODY_KIND_EXPRESSION,
	CALLABLE_BODY_KIND_UNSUPPORTED,
} from "src/constants";
import type { CallableBodyKind } from "src/model_types";
import type { CallableNodeBodyResolver } from "src/runtime_types";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import ts from "typescript";

/** Responsibilities: _block body classification_, _expression body classification_. **/
export class TypeScriptCallableBody {
	private readonly _supported_kinds: Set<ts.SyntaxKind>;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _expression callable body resolution_. **/
	private expression_body<T>(expression_callable: ts.Node, missing: T, present: CallableNodeBodyResolver<T>): T {
		return this._typescript.expression_construction.arrow_function(expression_callable).visit(
			(arrow) => present(arrow.body),
			() =>
				this._typescript.callable_declaration.function_expression(expression_callable).visit(
					(function_expression) => present(function_expression.body),
					() => missing,
				),
		);
	}

	/** Responsibilities: _callable syntax policy ownership_. **/
	public constructor(supported_kinds: readonly ts.SyntaxKind[], typescript: TypeScriptModuleAdapterDependencies) {
		this._supported_kinds = new Set(supported_kinds);
		this._typescript = typescript;
	}

	/** Responsibilities: _public operation_. **/
	public resolve<T>(callable_node: ts.Node, missing: T, present: CallableNodeBodyResolver<T>): T {
		const kind = this.body_kind(callable_node);
		if (kind === CALLABLE_BODY_KIND_UNSUPPORTED) {
			return missing;
		}
		if (kind === CALLABLE_BODY_KIND_EXPRESSION) {
			return this.expression_body(callable_node, missing, present);
		}
		let result = missing;
		callable_node.forEachChild((child) => {
			if (child.kind === ts.SyntaxKind.Block) {
				result = present(child);
			}
		});
		return result;
	}

	/** Responsibilities: _classification callable body kind_. **/
	public body_kind(candidate: ts.Node): CallableBodyKind {
		if (!this._supported_kinds.has(candidate.kind)) {
			return CALLABLE_BODY_KIND_UNSUPPORTED;
		}
		if (candidate.kind === ts.SyntaxKind.ArrowFunction || candidate.kind === ts.SyntaxKind.FunctionExpression) {
			return CALLABLE_BODY_KIND_EXPRESSION;
		}
		return CALLABLE_BODY_KIND_DECLARATION;
	}
}
