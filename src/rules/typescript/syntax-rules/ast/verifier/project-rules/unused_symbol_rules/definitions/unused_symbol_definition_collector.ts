import { CALLABLE_BODY_KIND_UNSUPPORTED, TYPESCRIPT_CACHE_OWNER } from "src/constants";
import type { UnusedSymbolDefinitionCollectorContract } from "src/contracts/protocols/global_analysis_protocols";
import { UNUSED_SYMBOL_KIND } from "src/core/constants";
import type { UnusedSymbolDefinition } from "src/core/unused_symbol_types";
import type { TypeScriptAstTypeNodeAdapterProtocol } from "src/project_protocols";
import type {
	TypeMemberCollectionRequest,
	TypeMemberDefinitionRequest,
	TypeMemberName,
} from "src/rules/typescript/syntax-rules/ast/verifier/project-rules/unused_symbol_rules/definitions/types";
import type { UnusedSymbolDefinitionCollection } from "src/rules/unused-symbol/unused_symbol_definition_collection";
import type { LintSourceRecordData } from "src/source_types";
import type { TypeScriptAstDeclarationAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstExpressionAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { AstClassNode, NamedSymbol, NormalizedAstSource, NormalizedAstSymbolReferences } from "src/types";
import type { AstClassField } from "src/types";
import type ts from "typescript";

/** Responsibilities: _unused symbol definition collection_, _definition deduplication_. **/
export class UnusedSymbolDefinitionCollector implements UnusedSymbolDefinitionCollectorContract {
	private readonly _source: LintSourceRecordData;
	private readonly _declarations: NormalizedAstSource;
	private readonly _references: NormalizedAstSymbolReferences;
	private readonly _definitions_index: UnusedSymbolDefinitionCollection;
	private readonly _type_nodes: TypeScriptAstTypeNodeAdapterProtocol;
	private readonly _declaration_adapters: TypeScriptAstDeclarationAdapterDependencies;
	private readonly _expression_adapters: TypeScriptAstExpressionAdapterDependencies;

	/** Responsibilities: _Python class-field filtering_. **/
	private python_field_excluded(external_class: boolean, field: AstClassField): boolean {
		if (this._source.language !== "python") {
			return false;
		}
		if (field.name === "__slots__") {
			return true;
		}
		if (field.class_scope !== true) {
			return false;
		}
		return external_class;
	}

	/** Responsibilities: _class definition collection_. **/
	private append_class_field(class_node: AstClassNode, field: AstClassField): void {
		if (this.python_field_excluded(class_node.classification.extends_external_class, field)) {
			return;
		}
		if (field.visibility !== "public") {
			return;
		}
		this._definitions_index.append({
			file: this._source.relative_path,
			line: field.line + 1,
			name: field.name,
			kind: UNUSED_SYMBOL_KIND.PublicField,
			owner: class_node.identity.name,
			owner_kind: "class",
			contract_names: class_node.structure.interfaces,
		});
	}

	/** Responsibilities: _class definition collection_. **/
	private append_class_definition(class_node: AstClassNode): void {
		if (class_node.classification.protocol || class_node.classification.type_contract) {
			return;
		}
		this._definitions_index.append({
			file: this._source.relative_path,
			line: class_node.identity.start + 1,
			name: class_node.identity.name,
			kind: UNUSED_SYMBOL_KIND.Class,
			owner: "",
			owner_kind: "module",
			contract_names: [],
		});
		for (const field of class_node.field_analysis.fields) {
			this.append_class_field(class_node, field);
		}
	}

	/** Responsibilities: _class definition aggregation_. **/
	private class_definitions(): void {
		for (const class_node of this._declarations.classes) {
			this.append_class_definition(class_node);
		}
	}

	/** Responsibilities: _type definition collection_. **/
	private type_definitions(): void {
		const class_names = new Set(this._declarations.classes.map((class_node) => class_node.identity.name));
		for (const declaration of this._references.type_declarations) {
			if (class_names.has(declaration.name)) {
				continue;
			}
			this._definitions_index.append({
				file: this._source.relative_path,
				line: declaration.line + 1,
				name: declaration.name,
				kind: UNUSED_SYMBOL_KIND.Type,
				owner: "",
				owner_kind: "module",
				contract_names: [],
			});
		}
		this.append_type_fields();
	}

	/** Responsibilities: _named symbol definition collection_. **/
	private named_definitions(): void {
		for (const symbol of this._references.named_symbols) {
			if (this._source.language === "python" && symbol.name === "__all__") {
				continue;
			}
			this.append_named_symbol(symbol);
		}
	}

	/** Responsibilities: _TypeScript field definition collection_. **/
	private append_type_fields(): void {
		if (this._source.language !== TYPESCRIPT_CACHE_OWNER) {
			return;
		}
		const source_file = this._source.typescript_ast.source_file_node();
		for (const statement of source_file.statements) {
			if (this._declaration_adapters.named.is_interface_declaration(statement)) {
				this.append_type_members({ source_file, owner: statement.name.text, members: statement.members });
				continue;
			}
			if (this._declaration_adapters.named.is_type_alias(statement)) {
				this.append_alias_fields(source_file, statement);
			}
		}
	}

	/** Responsibilities: _type alias field collection_. **/
	private append_alias_fields(source_file: ts.SourceFile, statement: ts.TypeAliasDeclaration): void {
		if (!this._type_nodes.is_type_literal(statement.type)) {
			return;
		}
		this.append_type_members({
			source_file,
			owner: statement.name.text,
			members: statement.type.members,
		});
	}

	/** Responsibilities: _type member definition insertion_. **/
	private record_type_member(request: TypeMemberDefinitionRequest): void {
		const { source_file, owner, member, name } = request;
		this._definitions_index.append({
			file: this._source.relative_path,
			line: source_file.getLineAndCharacterOfPosition(member.getStart(source_file)).line + 1,
			name,
			kind: UNUSED_SYMBOL_KIND.PublicField,
			owner,
			owner_kind: "type",
			contract_names: [],
		});
	}

	/** Responsibilities: _type member definition collection_. **/
	private append_type_members(request: TypeMemberCollectionRequest): void {
		for (const member of request.members) {
			this.append_type_member(request, member);
		}
	}

	/** Responsibilities: _property member collection_. **/
	private append_type_member(request: TypeMemberCollectionRequest, member: ts.TypeElement): void {
		if (!this._declaration_adapters.members.is_property_signature(member)) {
			return;
		}
		const name = this.type_member_name(member.name);
		if (name.kind === CALLABLE_BODY_KIND_UNSUPPORTED) {
			return;
		}
		this.record_type_member({
			source_file: request.source_file,
			owner: request.owner,
			member,
			name: name.value,
		});
	}

	/** Responsibilities: _type member name classification_. **/
	private type_member_name(member_name: ts.PropertyName): TypeMemberName {
		if (this._expression_adapters.shape.is_identifier(member_name)) {
			return { kind: "named", value: member_name.text };
		}
		if (this._expression_adapters.literals.is_string_literal(member_name)) {
			return { kind: "named", value: member_name.text };
		}
		if (this._expression_adapters.literals.is_numeric_literal(member_name)) {
			return { kind: "named", value: member_name.text };
		}
		return { kind: CALLABLE_BODY_KIND_UNSUPPORTED, value: "" };
	}

	/** Responsibilities: _named variable definition classification_. **/
	private append_named_symbol(symbol: NamedSymbol): void {
		if (symbol.is_module_constant === true) {
			this._definitions_index.append({
				file: this._source.relative_path,
				line: symbol.line + 1,
				name: symbol.name,
				kind: UNUSED_SYMBOL_KIND.Constant,
				owner: "",
				owner_kind: "module",
				contract_names: [],
			});
			return;
		}
		if (symbol.is_module_variable === true) {
			this._definitions_index.append({
				file: this._source.relative_path,
				line: symbol.line + 1,
				name: symbol.name,
				kind: UNUSED_SYMBOL_KIND.ModuleVariable,
				owner: "",
				owner_kind: "module",
				contract_names: [],
			});
		}
	}

	/** Responsibilities: _source definition aggregation_. **/
	public constructor(
		source: LintSourceRecordData,
		definitions_index: UnusedSymbolDefinitionCollection,
		type_nodes: TypeScriptAstTypeNodeAdapterProtocol,
		declaration_adapters: TypeScriptAstDeclarationAdapterDependencies,
		expression_adapters: TypeScriptAstExpressionAdapterDependencies,
	) {
		this._source = source;
		this._declarations = source.normalized_ast.source;
		this._references = source.normalized_ast.references;
		this._definitions_index = definitions_index;
		this._type_nodes = type_nodes;
		this._declaration_adapters = declaration_adapters;
		this._expression_adapters = expression_adapters;
	}

	/** Responsibilities: _source definitions_. **/
	public definitions(): UnusedSymbolDefinition[] {
		this.class_definitions();
		this.type_definitions();
		this.named_definitions();
		return this._definitions_index.all();
	}
}
