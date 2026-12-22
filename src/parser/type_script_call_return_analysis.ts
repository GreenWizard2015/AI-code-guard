import { TypeScriptReferenceType } from "src/parser/analysis/module-resolution/type_script_reference_type";
import type { TypeScriptCallReturnAnalysisContract } from "src/typescript_analysis_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstExpressionWrapperAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _invocation result expressions_, _reference owner resolution_. **/
export class TypeScriptCallReturnAnalysis implements TypeScriptCallReturnAnalysisContract {
	private readonly _reference_type: typeof TypeScriptReferenceType;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;
	private readonly _expression_wrappers: TypeScriptAstExpressionWrapperAdapterProtocol;
	private readonly _owner_cache: WeakMap<ts.TypeNode, string>;
	private readonly _expression_cache: WeakMap<ts.Expression, ts.Expression>;
	/** Responsibilities: _single output wrapper removal_. **/
	private unwrap_wrapper(wrapper: ts.Expression): ts.Expression {
		if (this._expression_wrappers.is_await_expression(wrapper)) {
			return wrapper.expression;
		}
		if (this._expression_wrappers.is_parenthesized_expression(wrapper)) {
			return wrapper.expression;
		}
		if (this._expression_wrappers.is_as_expression(wrapper)) {
			return wrapper.expression;
		}
		if (this._expression_wrappers.is_satisfies_expression(wrapper)) {
			return wrapper.expression;
		}
		if (this._expression_wrappers.is_type_assertion(wrapper)) {
			return wrapper.expression;
		}
		return wrapper;
	}

	/** Responsibilities: _AST reference cache initialization_. **/
	public constructor(ast_adapters: TypeScriptAstAdapterDependencies) {
		this._reference_type = TypeScriptReferenceType;
		this._ast_adapters = ast_adapters;
		this._expression_wrappers = ast_adapters.expressions.wrappers;
		this._owner_cache = new WeakMap();
		this._expression_cache = new WeakMap();
	}

	/** Responsibilities: _resolution owner represented output_. **/
	public reference_owner(type: ts.TypeNode): string {
		const cached = this._owner_cache.get(type);
		if (cached !== undefined) {
			return cached;
		}
		const reference = new this._reference_type(type, this._ast_adapters.module_analysis.type_nodes);
		const owner = reference.return_owner();
		this._owner_cache.set(type, owner);
		return owner;
	}

	/** Responsibilities: _unwrap nested output expressions_. **/
	public unwrapped_expression(expression: ts.Expression): ts.Expression {
		const cached = this._expression_cache.get(expression);
		if (cached !== undefined) {
			return cached;
		}
		let current = expression;
		while (true) {
			const next = this.unwrap_wrapper(current);
			if (next === current) {
				this._expression_cache.set(expression, current);
				return current;
			}
			current = next;
		}
	}

	/** Responsibilities: _legacy wrapped expression collection_. **/
	public unwrap_expression(expression: ts.Expression): ts.Expression[] {
		return [this.unwrapped_expression(expression)];
	}
}
