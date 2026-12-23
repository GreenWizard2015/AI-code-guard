import type {
	BlockBindingQuery,
	CatchBindingQuery,
	DeclarationBindingQuery,
	ForInBindingQuery,
	ForOfBindingQuery,
	FunctionScopedDeclarationQuery,
	ParameterBindingQuery,
	ScopeShadowQuery,
	VariableStatementBindingQuery,
} from "src/rules/typescript/syntax-rules/ast/verifier/integration_shadow_types";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptCompilerSemanticsAdapterProtocol } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptAstCallableDeclarationAdapterProtocol,
	TypeScriptAstMemberDeclarationAdapterProtocol,
} from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type {
	TypeScriptAstControlStatementAdapterProtocol,
	TypeScriptAstLoopStatementAdapterProtocol,
} from "src/type_script_ast_statement_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _binding name resolution_, _declaration shadow analysis_. **/
export class IntegrationDeclarationShadows {
	private readonly _expressions: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _members: TypeScriptAstMemberDeclarationAdapterProtocol;
	private readonly _callables: TypeScriptAstCallableDeclarationAdapterProtocol;
	private readonly _compiler_semantics: TypeScriptCompilerSemanticsAdapterProtocol;
	private readonly _controls: TypeScriptAstControlStatementAdapterProtocol;
	private readonly _loops: TypeScriptAstLoopStatementAdapterProtocol;

	/** Responsibilities: _binding pattern name collection_. **/
	private binding_names(name: ts.BindingName): string[] {
		if (this._expressions.is_identifier(name)) {
			return [name.text];
		}
		const names: string[] = [];
		for (const element of name.elements) {
			if (this._members.is_binding_element(element)) {
				names.push(...this.binding_names(element.name));
			}
		}
		return names;
	}

	/** Responsibilities: _for-of binding resolution_. **/
	private for_of_shadowed(query: ForOfBindingQuery): boolean {
		if (!this._members.is_declaration_list(query.loop.initializer)) {
			return false;
		}
		for (const declaration of query.loop.initializer.declarations) {
			if (this.binding_names(declaration.name).includes(query.imported_name)) {
				return true;
			}
		}
		return false;
	}

	/** Responsibilities: _for-in binding resolution_. **/
	private for_in_shadowed(query: ForInBindingQuery): boolean {
		if (!this._members.is_declaration_list(query.loop.initializer)) {
			return false;
		}
		for (const declaration of query.loop.initializer.declarations) {
			if (this.binding_names(declaration.name).includes(query.imported_name)) {
				return true;
			}
		}
		return false;
	}

	/** Responsibilities: _catch binding resolution_. **/
	private catch_binding_shadowed(query: CatchBindingQuery): boolean {
		const binding = query.catch_clause.variableDeclaration;
		if (binding === undefined) {
			return false;
		}
		return this.binding_names(binding.name).includes(query.imported_name);
	}

	/** Responsibilities: _callable parameter shadowing_. **/
	private parameter_binding_shadowed(query: ParameterBindingQuery): boolean {
		for (const parameter of query.callable.parameters) {
			if (this.binding_names(parameter.name).includes(query.imported_name)) {
				return true;
			}
		}
		return false;
	}

	/** Responsibilities: _block declaration shadowing_. **/
	private block_binding_shadowed(query: BlockBindingQuery): boolean {
		for (const statement of query.block.statements) {
			if (this._members.is_variable_statement(statement)) {
				if (this.variable_binding_shadowed({ statement, imported_name: query.imported_name })) {
					return true;
				}
			}
			if (this.declaration_binding_shadowed({ statement, imported_name: query.imported_name })) {
				return true;
			}
		}
		return false;
	}

	/** Responsibilities: _declaration name shadowing_. **/
	private declaration_binding_shadowed(query: DeclarationBindingQuery): boolean {
		const statement = query.statement;
		if (this._callables.is_function_declaration(statement)) {
			return statement.name !== undefined && statement.name.text === query.imported_name;
		}
		if (this._callables.is_class_declaration(statement)) {
			return statement.name !== undefined && statement.name.text === query.imported_name;
		}
		return false;
	}

	/** Responsibilities: _variable statement binding shadowing_. **/
	private variable_binding_shadowed(query: VariableStatementBindingQuery): boolean {
		for (const declaration of query.statement.declarationList.declarations) {
			if (this.binding_names(declaration.name).includes(query.imported_name)) {
				return true;
			}
		}
		return false;
	}

	/** Responsibilities: _AST adapter dependency initialization_. **/
	public constructor(adapters: TypeScriptAstAdapterDependencies) {
		this._expressions = adapters.expressions.shape;
		this._members = adapters.declarations.members;
		this._callables = adapters.declarations.callables;
		this._compiler_semantics = adapters.compiler.compiler_semantics;
		this._controls = adapters.statements.control;
		this._loops = adapters.statements.loops;
	}

	/** Responsibilities: _function scoped declaration matching_. **/
	public function_scoped_declaration(query: FunctionScopedDeclarationQuery): boolean {
		const candidate = query.candidate;
		if (!this._members.is_variable_declaration(candidate)) {
			return false;
		}
		if (!this._members.is_declaration_list(candidate.parent)) {
			return false;
		}
		if (!this._compiler_semantics.function_scoped(candidate.parent)) {
			return false;
		}
		return this.binding_names(candidate.name).includes(query.variable_name);
	}

	/** Responsibilities: _declaration scope shadow analysis_. **/
	public scope_binding_shadowed(query: ScopeShadowQuery): boolean {
		if (this._callables.is_function_like(query.scope_node)) {
			return this.parameter_binding_shadowed({ callable: query.scope_node, imported_name: query.imported_name });
		}
		if (this._controls.is_catch_clause(query.scope_node)) {
			return this.catch_binding_shadowed({ catch_clause: query.scope_node, imported_name: query.imported_name });
		}
		if (this._loops.is_block(query.scope_node)) {
			return this.block_binding_shadowed({ block: query.scope_node, imported_name: query.imported_name });
		}
		if (this._loops.is_for_of(query.scope_node)) {
			return this.for_of_shadowed({ loop: query.scope_node, imported_name: query.imported_name });
		}
		if (this._loops.is_for_in(query.scope_node)) {
			return this.for_in_shadowed({ loop: query.scope_node, imported_name: query.imported_name });
		}
		return false;
	}
}
