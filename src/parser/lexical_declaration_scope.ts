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
import type { LexicalDeclarationNameQuery, LexicalShadowedNameQuery } from "src/typescript_runtime_protocols";
import ts from "typescript";

/** Responsibilities: _lexical declaration identity_, _binding pattern matching_, _function scope classification_. **/
export class LexicalDeclarationScope {
	private readonly _source_file: ts.SourceFile;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _expression_literals: TypeScriptAstExpressionLiteralAdapterProtocol;
	private readonly _module_bindings: ModuleBindingAdapterProtocol;
	private readonly _declaration_callables: TypeScriptAstCallableDeclarationAdapterProtocol;
	private readonly _declaration_members: TypeScriptAstMemberDeclarationAdapterProtocol;
	private readonly _declaration_named: TypeScriptAstNamedDeclarationAdapterProtocol;

	/** Responsibilities: _binding pattern name lookup_. **/
	private binding_contains_name(binding: ts.BindingName, binding_name: string): boolean {
		if (this._expression_shape.is_identifier(binding)) {
			return binding.text === binding_name;
		}
		return binding.elements.some(
			(element) =>
				!this._expression_shape.is_omitted_expression(element) &&
				this.binding_contains_name(element.name, binding_name),
		);
	}

	/** Responsibilities: _named import binding lookup_. **/
	private import_binding_name(bindings: ts.NamedImportBindings, binding_name: string): boolean {
		if (this._module_bindings.is_namespace_import(bindings)) {
			return bindings.name.text === binding_name;
		}
		return bindings.elements.some((specifier) => specifier.name.text === binding_name);
	}

	/** Responsibilities: _import clause name lookup_. **/
	private import_clause_name(clause: ts.ImportClause, clause_name: string): boolean {
		const default_name = clause.name;
		if (default_name !== undefined && default_name.text === clause_name) {
			return true;
		}
		const bindings = clause.namedBindings;
		if (bindings === undefined) {
			return false;
		}
		return this.import_binding_name(bindings, clause_name);
	}

	/** Responsibilities: _import declaration name lookup_. **/
	private import_declaration_name(query: LexicalDeclarationNameQuery): boolean {
		const { node, name } = query;
		if (!this._module_bindings.is_import_declaration(node)) {
			return false;
		}
		if (!this._expression_literals.is_string_literal(node.moduleSpecifier)) {
			return false;
		}
		const clause = node.importClause;
		if (clause === undefined) {
			return false;
		}
		return this.import_clause_name(clause, name);
	}

	/** Responsibilities: _type declaration name matching_. **/
	private type_declaration_name(type_declaration: ts.Node, type_name: string): boolean {
		if (this._declaration_named.is_type_alias(type_declaration)) {
			return type_declaration.name.text === type_name;
		}
		if (this._declaration_named.is_interface_declaration(type_declaration)) {
			return type_declaration.name.text === type_name;
		}
		if (type_declaration.kind === ts.SyntaxKind.TypeParameter) {
			const identifier = type_declaration.getChildren().find((child) => child.kind === ts.SyntaxKind.Identifier);
			return identifier !== undefined && identifier.getText(this._source_file) === type_name;
		}
		return false;
	}

	/** Responsibilities: _value declaration name matching_. **/
	private value_declaration_name(value_declaration: ts.Node, value_name: string): boolean {
		const variable = this._declaration_members.is_variable_declaration(value_declaration);
		const parameter = this._declaration_members.is_parameter(value_declaration);
		if (variable || parameter) {
			return this.binding_contains_name(value_declaration.name, value_name);
		}
		if (!this._declaration_callables.is_function_declaration(value_declaration)) {
			return false;
		}
		const name = value_declaration.name;
		return name !== undefined && name.text === value_name;
	}

	/** Responsibilities: _shared declaration name matching_. **/
	private shared_declaration_name(node: ts.Node, declaration_name: string): boolean {
		if (this._declaration_callables.is_class_declaration(node)) {
			const name = node.name;
			return name !== undefined && name.text === declaration_name;
		}
		if (this._declaration_named.is_enum_declaration(node)) {
			return node.name.text === declaration_name;
		}
		if (!this._module_bindings.is_import_declaration(node)) {
			return false;
		}
		return this.import_declaration_name({ node, name: declaration_name });
	}

	/** Responsibilities: _lexical declaration analysis setup_. **/
	public constructor(source_file: ts.SourceFile, ast_adapters: TypeScriptAstAdapterDependencies) {
		this._source_file = source_file;
		this._expression_shape = ast_adapters.expressions.shape;
		this._expression_literals = ast_adapters.expressions.literals;
		this._module_bindings = ast_adapters.module_analysis.module_bindings;
		this._declaration_callables = ast_adapters.declarations.callables;
		this._declaration_members = ast_adapters.declarations.members;
		this._declaration_named = ast_adapters.declarations.named;
	}

	/** Responsibilities: _declaration name lookup_. **/
	public declaration_name(query: LexicalShadowedNameQuery): boolean {
		if (query.type_name) {
			return this.type_declaration_name(query.node, query.name);
		}
		if (this.value_declaration_name(query.node, query.name)) {
			return true;
		}
		return this.shared_declaration_name(query.node, query.name);
	}

	/** Responsibilities: _function parameter binding lookup_. **/
	public parameters_match(scope: ts.Node, name: string, type_name: boolean): boolean {
		if (!this._declaration_callables.is_function_like(scope)) {
			return false;
		}
		const parameter_matches = scope.parameters.some(
			(parameter) => !type_name && this.binding_contains_name(parameter.name, name),
		);
		const type_parameters = scope.typeParameters;
		if (type_parameters === undefined) {
			return parameter_matches;
		}
		return parameter_matches || type_parameters.some((parameter) => parameter.name.text === name);
	}
}
