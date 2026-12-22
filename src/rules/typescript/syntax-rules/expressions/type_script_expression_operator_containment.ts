import type { TypeScriptExpressionOperatorContainmentContract } from "src/rules/typescript/syntax-rules/expressions/protocols";
import { TypeScriptOperatorContainmentQuery } from "src/rules/typescript/syntax-rules/expressions/type_script_operator_containment_query";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import ts from "typescript";

/** Responsibilities: _operator child membership_, _operator classification cache_. **/
export class TypeScriptExpressionOperatorContainment implements TypeScriptExpressionOperatorContainmentContract {
	private readonly _operator_kinds: ReadonlySet<ts.SyntaxKind>;
	private readonly _operator_cache: WeakMap<ts.Node, boolean>;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _operator expression registry initialization_. **/
	public constructor(typescript: TypeScriptModuleAdapterDependencies) {
		this._operator_cache = new WeakMap();
		this._typescript = typescript;
		this._operator_kinds = new Set([
			ts.SyntaxKind.BinaryExpression,
			ts.SyntaxKind.CallExpression,
			ts.SyntaxKind.NewExpression,
			ts.SyntaxKind.PropertyAccessExpression,
			ts.SyntaxKind.ElementAccessExpression,
			ts.SyntaxKind.ConditionalExpression,
			ts.SyntaxKind.AwaitExpression,
			ts.SyntaxKind.VoidExpression,
			ts.SyntaxKind.NonNullExpression,
			ts.SyntaxKind.PrefixUnaryExpression,
			ts.SyntaxKind.AsExpression,
			ts.SyntaxKind.TypeAssertionExpression,
			ts.SyntaxKind.SatisfiesExpression,
		]);
	}

	/** Responsibilities: _operator expression candidate selection_. **/
	public handles(candidate: ts.Node): boolean {
		const cached = this._operator_cache.get(candidate);
		if (cached !== undefined) {
			return cached;
		}
		const handled = this._operator_kinds.has(candidate.kind);
		this._operator_cache.set(candidate, handled);
		return handled;
	}

	/** Responsibilities: _nested operator membership_. **/
	public contains(parent: ts.Node, nested_node: ts.Node): boolean {
		const query = new TypeScriptOperatorContainmentQuery(parent, nested_node, this._typescript);
		if (query.specialized_contains()) {
			return true;
		}
		return query.fallback_contains();
	}
}
