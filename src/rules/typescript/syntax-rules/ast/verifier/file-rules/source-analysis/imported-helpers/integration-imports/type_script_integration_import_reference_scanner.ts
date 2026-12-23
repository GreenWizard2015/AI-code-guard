import type {
	CallableNodeMatch,
	CallableRuntimeCallVisitor,
	ModuleBindings,
	ModuleReferenceContext,
} from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/imported-helpers/protocols";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _module binding reference detection_, _integration call detection_. **/
export class TypeScriptIntegrationImportReferenceScanner {
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _module identifier binding reference_. **/
	private binding_reference(expression: ts.Node, bindings: ModuleBindings): boolean {
		return this._typescript.syntax.identifier(expression).visit(
			(identifier) => {
				if (this._typescript.module_analysis.property_name_reference(identifier)) {
					return false;
				}
				if (this._typescript.module_analysis.declaration_binding_name(identifier)) {
					return false;
				}
				return bindings.has(identifier.text);
			},
			() => false,
		);
	}

	/** Responsibilities: _integration scanner state_. **/
	public constructor(typescript: TypeScriptModuleAdapterDependencies) {
		this._typescript = typescript;
	}

	/** Responsibilities: _module binding reference traversal_. **/
	public module_reference(expression: ts.Node, context: ModuleReferenceContext): boolean {
		if (this._typescript.module_analysis.non_runtime_syntax(expression)) {
			return false;
		}
		if (this.binding_reference(expression, context.bindings)) {
			return true;
		}
		let found = false;
		this._typescript.traversal.for_each_child(expression, (child) => {
			if (!found) {
				found = this.module_reference(child, context);
			}
		});
		return found;
	}

	/** Responsibilities: _module integration call traversal_. **/
	public module_call(statement: ts.Node, context: ModuleReferenceContext): boolean {
		if (this._typescript.module_analysis.non_runtime_syntax(statement)) {
			return false;
		}
		const has_module_call = this._typescript.expression_construction.call_expression(statement).visit(
			(call) => this.module_reference(call.expression, context),
			() => false,
		);
		if (has_module_call) {
			return true;
		}
		let found = false;
		this._typescript.traversal.for_each_child(statement, (child) => {
			if (!found) {
				found = this.module_reference(child, context);
			}
		});
		return found;
	}

	/** Responsibilities: _first matching node traversal_. **/
	public contains_matching_node(node: ts.Node, matches: CallableNodeMatch): boolean {
		const decision = matches(node);
		if (decision === "match") {
			return true;
		}
		if (decision === "skip") {
			return false;
		}
		let found = false;
		this._typescript.traversal.for_each_child(node, (child) => {
			if (!found) {
				found = this.contains_matching_node(child, matches);
			}
		});
		return found;
	}

	/** Responsibilities: _runtime call traversal_. **/
	public visit_runtime_calls(node: ts.Node, visit_call: CallableRuntimeCallVisitor): void {
		const is_function_like = this._typescript.callable_declaration.function_like(node).visit(
			() => true,
			() => false,
		);
		if (is_function_like) {
			return;
		}
		this._typescript.expression_construction.call_expression(node).visit(
			(call) => visit_call(call),
			() => undefined,
		);
		this._typescript.traversal.for_each_child(node, (child) => this.visit_runtime_calls(child, visit_call));
	}
}
