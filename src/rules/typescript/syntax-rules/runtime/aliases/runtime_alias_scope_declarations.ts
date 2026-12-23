import type { TypeScriptAstTraversalAdapterProtocol } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptAstCallableDeclarationAdapterProtocol,
	TypeScriptAstMemberDeclarationAdapterProtocol,
	TypeScriptAstNamedDeclarationAdapterProtocol,
} from "src/type_script_ast_declaration_adapter_protocols";
import type {
	TypeScriptAstExpressionShapeAdapterProtocol,
	TypeScriptAstExpressionWrapperAdapterProtocol,
} from "src/type_script_ast_expression_adapter_protocols";
import type {
	TypeScriptAstControlStatementAdapterProtocol,
	TypeScriptAstLoopStatementAdapterProtocol,
} from "src/type_script_ast_statement_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _alias scope declarations_, _scope boundary classification_. **/
export class RuntimeAliasScopeDeclarations {
	private readonly _callables: TypeScriptAstCallableDeclarationAdapterProtocol;
	private readonly _members: TypeScriptAstMemberDeclarationAdapterProtocol;
	private readonly _named: TypeScriptAstNamedDeclarationAdapterProtocol;
	private readonly _expressions: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _wrappers: TypeScriptAstExpressionWrapperAdapterProtocol;
	private readonly _loops: TypeScriptAstLoopStatementAdapterProtocol;
	private readonly _control: TypeScriptAstControlStatementAdapterProtocol;
	private readonly _traversal: TypeScriptAstTraversalAdapterProtocol;

	/** Responsibilities: _binding name matching_. **/
	private binding_contains_name(binding: ts.BindingName, binding_target: string): boolean {
		if (this._expressions.is_identifier(binding)) {
			return binding.text === binding_target;
		}
		return binding.elements.some((element) => {
			if (this._expressions.is_omitted_expression(element)) {
				return false;
			}
			if (!this._members.is_binding_element(element)) {
				return false;
			}
			return this.binding_contains_name(element.name, binding_target);
		});
	}

	/** Responsibilities: _binding shadow detection_. **/
	private binding_declares(binding_scope: ts.Node, parameter_target: string): boolean {
		if (this._callables.is_function_like(binding_scope)) {
			const has_parameter = binding_scope.parameters.some((parameter) =>
				this.binding_contains_name(parameter.name, parameter_target),
			);
			if (has_parameter) {
				return true;
			}
		}
		if (this._control.is_catch_clause(binding_scope)) {
			if (binding_scope.variableDeclaration !== undefined) {
				if (this.binding_contains_name(binding_scope.variableDeclaration.name, parameter_target)) {
					return true;
				}
			}
		}
		return false;
	}

	/** Responsibilities: _nested scope declaration search_. **/
	private nested_declares(nested_scope: ts.Node, declaration_target: string): boolean {
		let found = false;
		const visit = (node: ts.Node): void => {
			if (found) {
				return;
			}
			if (node !== nested_scope && this.boundary(node)) {
				return;
			}
			if (this.declaration_name_matches(node, declaration_target)) {
				found = true;
				return;
			}
			this._traversal.for_each_child(node, visit);
		};
		this._traversal.for_each_child(nested_scope, visit);
		return found;
	}

	/** Responsibilities: _scope declaration name_. **/
	private declaration_name_matches(declaration_candidate: ts.Node, declared_name: string): boolean {
		if (this._members.is_variable_declaration(declaration_candidate)) {
			return this.binding_contains_name(declaration_candidate.name, declared_name);
		}
		if (this._callables.is_function_declaration(declaration_candidate)) {
			const name = declaration_candidate.name;
			return name !== undefined && name.text === declared_name;
		}
		if (this._callables.is_class_declaration(declaration_candidate)) {
			const name = declaration_candidate.name;
			return name !== undefined && name.text === declared_name;
		}
		return false;
	}

	/** Responsibilities: _scope declaration dependencies_. **/
	public constructor(ast_adapters: TypeScriptAstAdapterDependencies) {
		this._callables = ast_adapters.declarations.callables;
		this._members = ast_adapters.declarations.members;
		this._named = ast_adapters.declarations.named;
		this._expressions = ast_adapters.expressions.shape;
		this._wrappers = ast_adapters.expressions.wrappers;
		this._loops = ast_adapters.statements.loops;
		this._control = ast_adapters.statements.control;
		this._traversal = ast_adapters.compiler.traversal;
	}

	/** Responsibilities: _scope declaration lookup_. **/
	public scope_declares_name(shadow_scope: ts.Node, shadowed_name: string): boolean {
		if (this.binding_declares(shadow_scope, shadowed_name)) {
			return true;
		}
		return this.nested_declares(shadow_scope, shadowed_name);
	}

	/** Responsibilities: _conditional scope boundary_. **/
	public conditional_boundary(branch_candidate: ts.Node): boolean {
		if (this._control.is_if_statement(branch_candidate)) {
			return true;
		}
		if (this._wrappers.is_conditional_expression(branch_candidate)) {
			return true;
		}
		if (this._control.is_switch_statement(branch_candidate)) {
			return true;
		}
		if (this._loops.is_iteration_statement(branch_candidate, false)) {
			return true;
		}
		if (this._control.is_catch_clause(branch_candidate)) {
			return true;
		}
		return this._callables.is_function_like(branch_candidate);
	}

	/** Responsibilities: _lexical boundary classification_. **/
	public boundary(scope_boundary: ts.Node): boolean {
		if (this._named.is_source_file(scope_boundary)) {
			return true;
		}
		if (this._loops.is_block(scope_boundary)) {
			return true;
		}
		if (this._named.is_module_block(scope_boundary)) {
			return true;
		}
		if (this._loops.is_iteration_statement(scope_boundary, false)) {
			return true;
		}
		if (this._control.is_catch_clause(scope_boundary)) {
			return true;
		}
		return this._callables.is_function_like(scope_boundary);
	}
}
