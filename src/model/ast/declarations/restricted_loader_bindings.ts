import { NODE_MODULE_CONTRACT } from "src/constants";
import type {
	RestrictedLoaderBindingRequest,
	RestrictedLoaderBindingsContract,
	VariableBinding,
	VariableBindingName,
} from "src/model/ast/declarations/type_script_restricted_loader_aliases_types";
import type { ModuleBindingAdapterProtocol } from "src/project_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptAstCallableDeclarationAdapterProtocol,
	TypeScriptAstMemberDeclarationAdapterProtocol,
	TypeScriptAstNamedDeclarationAdapterProtocol,
} from "src/type_script_ast_declaration_adapter_protocols";
import type {
	TypeScriptAstExpressionLiteralAdapterProtocol,
	TypeScriptAstExpressionShapeAdapterProtocol,
} from "src/type_script_ast_expression_adapter_protocols";
import type { TypeScriptAstLoopStatementAdapterProtocol } from "src/type_script_ast_statement_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _restricted loader import lookup_, _lexical binding lookup_. **/
export class RestrictedLoaderBindings implements RestrictedLoaderBindingsContract {
	private readonly _source_file: ts.SourceFile;
	private readonly _callables: TypeScriptAstCallableDeclarationAdapterProtocol;
	private readonly _module_bindings: ModuleBindingAdapterProtocol;
	private readonly _expression_literals: TypeScriptAstExpressionLiteralAdapterProtocol;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _members: TypeScriptAstMemberDeclarationAdapterProtocol;
	private readonly _named_declarations: TypeScriptAstNamedDeclarationAdapterProtocol;
	private readonly _loops: TypeScriptAstLoopStatementAdapterProtocol;

	/** Responsibilities: _loader import binding names_. **/
	private imported_binding_name(element: ts.ImportSpecifier): string {
		if (element.propertyName === undefined) {
			return element.name.text;
		}
		return element.propertyName.text;
	}

	/** Responsibilities: _named import alias matching_. **/
	private matches_import_alias(named_bindings: ts.NamedImportBindings, import_binding_alias: string): boolean {
		if (!this._module_bindings.is_named_imports(named_bindings)) {
			return false;
		}
		return named_bindings.elements.some(
			(element) =>
				this.imported_binding_name(element) === NODE_MODULE_CONTRACT.create_require &&
				element.name.text === import_binding_alias,
		);
	}

	/** Responsibilities: _loader import binding match_. **/
	private imported_loader_binding(declaration: ts.ImportDeclaration, import_binding_alias: string): boolean {
		const module_specifier = declaration.moduleSpecifier;
		if (!this._expression_literals.is_string_literal(module_specifier)) {
			return false;
		}
		if (module_specifier.text !== NODE_MODULE_CONTRACT.specifier) {
			return false;
		}
		const import_clause = declaration.importClause;
		if (import_clause === undefined) {
			return false;
		}
		const named_bindings = import_clause.namedBindings;
		if (named_bindings === undefined) {
			return false;
		}
		return this.matches_import_alias(named_bindings, import_binding_alias);
	}

	/** Responsibilities: _scope parameter binding match_. **/
	private parameter_binds(parameter_owner: ts.Node, parameter_name: string): boolean {
		if (!this._callables.is_function_like(parameter_owner)) {
			return false;
		}
		return parameter_owner.parameters.some(
			(parameter) => this._expression_shape.is_identifier(parameter.name) && parameter.name.text === parameter_name,
		);
	}

	/** Responsibilities: _object binding declaration lookup_. **/
	private object_binding_declaration(
		declaration: ts.VariableDeclaration,
		binding_name: VariableBindingName,
	): VariableBinding {
		if (!this._members.is_object_pattern(declaration.name)) {
			return { found: false, node: declaration };
		}
		const element = declaration.name.elements.find((candidate) => this.named_binding(candidate, binding_name.name));
		if (element === undefined) {
			return { found: false, node: declaration };
		}
		return { found: true, node: declaration };
	}

	/** Responsibilities: _object binding name matching_. **/
	private named_binding(candidate: ts.BindingElement, expected_name: string): boolean {
		if (!this._expression_shape.is_identifier(candidate.name)) {
			return false;
		}
		return candidate.name.text === expected_name;
	}

	/** Responsibilities: _scope variable declaration lookup_. **/
	private statement_binding(statement: ts.Statement, binding_name: VariableBindingName): VariableBinding {
		if (!this._members.is_variable_statement(statement)) {
			return { found: false, node: statement };
		}
		for (const declaration of statement.declarationList.declarations) {
			if (this._expression_shape.is_identifier(declaration.name) && declaration.name.text === binding_name.name) {
				return { found: true, node: declaration };
			}
			const binding = this.object_binding_declaration(declaration, binding_name);
			if (binding.found) {
				return binding;
			}
		}
		return { found: false, node: statement };
	}

	/** Responsibilities: _lexical scope variable lookup_. **/
	private declaration_in_scope(statement_owner: ts.Node, scope_variable_name: VariableBindingName): VariableBinding {
		if (this._loops.is_block(statement_owner)) {
			return this.binding_in_statements(statement_owner.statements, statement_owner, scope_variable_name);
		}
		if (this._named_declarations.is_source_file(statement_owner)) {
			return this.binding_in_statements(statement_owner.statements, statement_owner, scope_variable_name);
		}
		return { found: false, node: statement_owner };
	}

	/** Responsibilities: _scope binding lookup_. **/
	private binding_in_statements(
		statements: readonly ts.Statement[],
		scope_owner: ts.Node,
		scope_variable_name: VariableBindingName,
	): VariableBinding {
		for (const statement of statements) {
			const binding = this.statement_binding(statement, scope_variable_name);
			if (binding.found) {
				return binding;
			}
		}
		return { found: false, node: scope_owner };
	}

	/** Responsibilities: _restricted loader bindings initialization_. **/
	public constructor(source_file: ts.SourceFile, ast_adapters: TypeScriptAstAdapterDependencies) {
		this._source_file = source_file;
		this._callables = ast_adapters.declarations.callables;
		this._module_bindings = ast_adapters.module_analysis.module_bindings;
		this._expression_literals = ast_adapters.expressions.literals;
		this._expression_shape = ast_adapters.expressions.shape;
		this._members = ast_adapters.declarations.members;
		this._named_declarations = ast_adapters.declarations.named;
		this._loops = ast_adapters.statements.loops;
	}

	/** Responsibilities: _createRequire import lookup_. **/
	public imported_create_require(import_local: string): boolean {
		for (const statement of this._source_file.statements) {
			if (this._module_bindings.is_import_declaration(statement)) {
				if (this.imported_loader_binding(statement, import_local)) {
					return true;
				}
			}
		}
		return false;
	}

	/** Responsibilities: _nearest loader variable binding_. **/
	public variable_binding(request: RestrictedLoaderBindingRequest): VariableBinding {
		const binding_name: VariableBindingName = { name: request.alias_name };
		let scope: ts.Node | undefined = request.location.parent;
		while (scope !== undefined) {
			if (this.parameter_binds(scope, request.alias_name)) {
				return { found: false, node: request.location };
			}
			const binding = this.declaration_in_scope(scope, binding_name);
			if (binding.found) {
				return binding;
			}
			scope = scope.parent;
		}
		return { found: false, node: request.location };
	}
}
