import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptModuleDeclarationStructureAdapterProtocol,
	TypeScriptModuleExpressionShapeAdapterProtocol,
	TypeScriptModuleImportAdapterProtocol,
	TypeScriptModuleMemberDeclarationAdapterProtocol,
	TypeScriptModuleSyntaxAdapterProtocol,
	TypeScriptTypeSyntaxClassifierAdapterProtocol,
} from "src/type_script_module_match_adapter_protocols";
import type { PlatformSourceImportScopeContract } from "src/typescript_analysis_protocols";
import type ts from "typescript";

/** Responsibilities: _platform runtime imports_, _platform type imports_. **/
export class PlatformSourceImportScope implements PlatformSourceImportScopeContract {
	private readonly _runtime_names: Set<string>;
	private readonly _type_names: Set<string>;
	private readonly _module_import: TypeScriptModuleImportAdapterProtocol;
	private readonly _syntax: TypeScriptModuleSyntaxAdapterProtocol;
	private readonly _type_syntax: TypeScriptTypeSyntaxClassifierAdapterProtocol;
	private readonly _members: TypeScriptModuleMemberDeclarationAdapterProtocol;
	private readonly _expressions: TypeScriptModuleExpressionShapeAdapterProtocol;
	private readonly _declarations: TypeScriptModuleDeclarationStructureAdapterProtocol;

	/** Responsibilities: _namespace import indexing_. **/
	private append_namespace_import(is_type_only: boolean, bindings: ts.NamespaceImport): void {
		this._type_names.add(bindings.name.text);
		if (!is_type_only) {
			this._runtime_names.add(bindings.name.text);
		}
	}

	/** Responsibilities: _named import indexing_. **/
	private append_named_imports(is_type_only: boolean, bindings: ts.NamedImports): void {
		for (const element of bindings.elements) {
			this._type_names.add(element.name.text);
			if (!is_type_only && !element.isTypeOnly) {
				this._runtime_names.add(element.name.text);
			}
		}
	}

	/** Responsibilities: _Node import collection_. **/
	private append_import_bindings(clause: ts.ImportClause): void {
		const bindings = clause.namedBindings;
		if (bindings === undefined) {
			return;
		}
		const handled_namespace = this._module_import.namespace_import(bindings).visit(
			(namespace_import) => {
				this.append_namespace_import(clause.isTypeOnly, namespace_import);
				return true;
			},
			() => false,
		);
		if (handled_namespace) {
			return;
		}
		this._module_import.named_imports(bindings).visit(
			(named_imports) => this.append_named_imports(clause.isTypeOnly, named_imports),
			() => undefined,
		);
	}

	/** Responsibilities: _Node import collection_. **/
	private append_import(statement: ts.Statement): void {
		this._module_import.import_declaration(statement).visit(
			(import_declaration) => {
				this._syntax.string_literal(import_declaration.moduleSpecifier).visit(
					(module_specifier) => {
						if (!module_specifier.text.startsWith("node:")) {
							return;
						}
						const clause = import_declaration.importClause;
						if (clause !== undefined) {
							this.append_import_bindings(clause);
						}
					},
					() => undefined,
				);
			},
			() => undefined,
		);
	}

	/** Responsibilities: _adapter field import classification_. **/
	private adapter_field_matches(owner: ts.ClassLikeDeclaration, field_name: string): boolean {
		for (const member of owner.members) {
			const matches = this._members.property_declaration(member).visit(
				(property) =>
					this._syntax.identifier(property.name).visit(
						(identifier) => identifier.text === field_name && this.node_api_type(property),
						() => false,
					),
				() => false,
			);
			if (matches) {
				return true;
			}
		}
		return false;
	}

	/** Responsibilities: _import scope initialization_. **/
	public constructor(typescript: TypeScriptModuleAdapterDependencies) {
		this._runtime_names = new Set<string>();
		this._type_names = new Set<string>();
		this._module_import = typescript.module_import;
		this._syntax = typescript.syntax;
		this._type_syntax = typescript.type_syntax;
		this._members = typescript.member_declaration;
		this._expressions = typescript.expression_shape;
		this._declarations = typescript.declaration_structure;
	}

	/** Responsibilities: _platform source import indexing_. **/
	public index(source_file: ts.SourceFile): void {
		for (const statement of source_file.statements) {
			this.append_import(statement);
		}
	}

	/** Responsibilities: _platform API call classification_. **/
	public node_api_call(call: ts.CallExpression): boolean {
		const expression = call.expression;
		return this._syntax.identifier(expression).visit(
			(identifier) => this._runtime_names.has(identifier.text),
			() =>
				this._expressions.property_access_expression(expression).visit(
					(property_access) =>
						this._syntax.identifier(property_access.expression).visit(
							(identifier) => this._runtime_names.has(identifier.text),
							() => false,
						),
					() => false,
				),
		);
	}

	/** Responsibilities: _platform adapter field classification_. **/
	public node_api_type(field: ts.PropertyDeclaration): boolean {
		if (field.type === undefined) {
			return false;
		}
		const field_type = field.type;
		return this._type_syntax.type_query_node(field_type).visit(
			(type_query) =>
				this._syntax.identifier(type_query.exprName).visit(
					(identifier) => this._type_names.has(identifier.text),
					() => false,
				),
			() =>
				this._type_syntax.type_reference_node(field_type).visit(
					(type_reference) =>
						this._syntax.identifier(type_reference.typeName).visit(
							(identifier) => this._type_names.has(identifier.text),
							() => false,
						),
					() => false,
				),
		);
	}

	/** Responsibilities: _platform adapter call classification_. **/
	public adapter_member(call: ts.CallExpression, field_name: string): boolean {
		let owner = call.parent;
		while (
			owner !== undefined &&
			!this._declarations.class_like(owner).visit(
				() => true,
				() => false,
			)
		) {
			owner = owner.parent;
		}
		if (owner === undefined) {
			return false;
		}
		return this._declarations.class_like(owner).visit(
			(class_like) => this.adapter_field_matches(class_like, field_name),
			() => false,
		);
	}
}
