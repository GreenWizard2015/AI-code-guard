import { CONTRACT_SUFFIX } from "src/constants";
import type { ModuleLevelObjectContract } from "src/linting/test-support/types";
import type { ModuleLevelObjectAstAdapters } from "src/linting/test-support/types";
import type { ModuleBindingAdapterProtocol } from "src/project_protocols";
import type { TypeScriptAstTypeNodeAdapterProtocol } from "src/project_protocols";
import type { SourceFileStringSetCache } from "src/source_types";
import type { TypeScriptAstMemberDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import { SyntaxKind } from "typescript";
import type ts from "typescript";

/** Responsibilities: _module contract objects_, _imported callable bindings_. **/
export class ModuleLevelObject implements ModuleLevelObjectContract {
	private readonly _bindings_by_file: SourceFileStringSetCache;
	private readonly _members: TypeScriptAstMemberDeclarationAdapterProtocol;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _module_bindings: ModuleBindingAdapterProtocol;
	private readonly _type_nodes: TypeScriptAstTypeNodeAdapterProtocol;

	/** Responsibilities: _qualified contract name_. **/
	private contract_name(name: ts.EntityName): string {
		let current_name = name;
		while (this._type_nodes.is_qualified_name(current_name)) {
			current_name = current_name.right;
		}
		return current_name.getText();
	}

	/** Responsibilities: _exported contract declaration_. **/
	private contract_declaration(parent: ts.Node): boolean {
		if (!this._members.is_variable_declaration(parent)) {
			return false;
		}
		const declaration_type = parent.type;
		if (declaration_type === undefined) {
			return false;
		}
		if (!this._type_nodes.is_type_reference(declaration_type)) {
			return false;
		}
		if (!this.exported_declaration(parent)) {
			return false;
		}
		return this.contract_name(declaration_type.typeName).endsWith(CONTRACT_SUFFIX);
	}

	/** Responsibilities: _exported variable declaration_. **/
	private exported_declaration(declaration: ts.VariableDeclaration): boolean {
		const declaration_list = declaration.parent;
		if (!this._members.is_declaration_list(declaration_list)) {
			return false;
		}
		const statement = declaration_list.parent;
		if (!this._members.is_variable_statement(statement)) {
			return false;
		}
		const modifiers = statement.modifiers;
		if (modifiers === undefined) {
			return false;
		}
		return modifiers.some((modifier) => modifier.kind === SyntaxKind.ExportKeyword);
	}

	/** Responsibilities: _runtime import clause members_. **/
	private append_imported_names(clause: ts.ImportClause, names: Set<string>): void {
		if (clause.isTypeOnly) {
			return;
		}
		if (clause.namedBindings === undefined) {
			return;
		}
		if (!this._module_bindings.is_named_imports(clause.namedBindings)) {
			return;
		}
		for (const element of clause.namedBindings.elements) {
			if (element.isTypeOnly) {
				continue;
			}
			names.add(element.name.text);
		}
	}

	/** Responsibilities: _runtime imported binding_. **/
	private imported_names(source_file: ts.SourceFile): ReadonlySet<string> {
		const cached = this._bindings_by_file.get(source_file);
		if (cached !== undefined) {
			return cached;
		}
		const names = new Set<string>();
		for (const statement of source_file.statements) {
			if (!this._module_bindings.is_import_declaration(statement)) {
				continue;
			}
			const import_clause = statement.importClause;
			if (import_clause !== undefined) {
				this.append_imported_names(import_clause, names);
			}
		}
		this._bindings_by_file.set(source_file, names);
		return names;
	}

	/** Responsibilities: _imported callable member count_. **/
	private imported_callable_count(object: ts.ObjectLiteralExpression): number {
		let count = 0;
		for (const property of object.properties) {
			if (this.callable_member(property, object.getSourceFile())) {
				count += 1;
			}
		}
		return count;
	}

	/** Responsibilities: _import binding cache_. **/
	public constructor(ast_adapters: ModuleLevelObjectAstAdapters) {
		this._members = ast_adapters.declarations.members;
		this._expression_shape = ast_adapters.expressions.shape;
		this._module_bindings = ast_adapters.module_bindings;
		this._type_nodes = ast_adapters.type_nodes;
		this._bindings_by_file = new WeakMap();
	}

	/** Responsibilities: _imported contract members_. **/
	public callable_member(property: ts.ObjectLiteralElementLike, source_file: ts.SourceFile): boolean {
		const names = this.imported_names(source_file);
		if (this._expression_shape.is_shorthand_assignment(property)) {
			return names.has(property.name.text);
		}
		if (!this._expression_shape.is_property_assignment(property)) {
			return false;
		}
		if (!this._expression_shape.is_identifier(property.initializer)) {
			return false;
		}
		const imported_identifier = property.initializer;
		return names.has(imported_identifier.text);
	}

	/** Responsibilities: _shared module contract detection_. **/
	public shared_contract(parent: ts.Node, object: ts.ObjectLiteralExpression): boolean {
		if (!this.contract_declaration(parent)) {
			return false;
		}
		return this.imported_callable_count(object) > 1;
	}
}
