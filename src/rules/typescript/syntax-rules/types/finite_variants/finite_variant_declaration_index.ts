import type { RuleContextContract } from "src/linting/types";
import type {
	FiniteVariantDiscriminantIndex,
	FiniteVariantDiscriminatedUnionIndexContract,
	FiniteVariantEnumIndexContract,
	FiniteVariantImportList,
	FiniteVariantImportNames,
	FiniteVariantIndex,
	FiniteVariantMembers,
	FiniteVariantNodeList,
	FiniteVariantSourceCache,
	FiniteVariantSourceIndex,
} from "src/rules/typescript/syntax-rules/types/types";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _finite declaration indexing_, _imported type resolution_. **/
export class FiniteVariantDeclarationIndex {
	private readonly _members_index: FiniteVariantIndex;
	private readonly _discriminants_index: FiniteVariantDiscriminantIndex;
	private readonly _imported_source_indexes: FiniteVariantSourceCache;
	private readonly _enum_index: FiniteVariantEnumIndexContract;
	private readonly _discriminated_unions: FiniteVariantDiscriminatedUnionIndexContract;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;
	public readonly _members_by_type: ReadonlyMap<string, FiniteVariantMembers>;
	public readonly _discriminants_by_type: ReadonlyMap<string, string>;

	/** Responsibilities: _string union member extraction_. **/
	private string_union_members(type_node: ts.TypeNode): FiniteVariantMembers {
		const members = this._typescript.syntax.union_type_node(type_node).visit((union_type) => union_type.types, (): FiniteVariantNodeList => [type_node],);
		const values: FiniteVariantMembers = new Set();
		let all_strings = true;
		for (const member of members) {
			this._typescript.syntax.literal_type_node(member).visit((literal_type) =>
					this._typescript.syntax.string_literal(literal_type.literal).visit((string_literal) => values.add(string_literal.text), () => {
							all_strings = false;
						},), () => {
					all_strings = false;
				},);
		}
		if (!all_strings) {
			return new Set();
		}
		return values;
	}

	/** Responsibilities: _single source index_. **/
	private source_members(imported_source_file: ts.SourceFile): FiniteVariantSourceIndex {
		const cached = this._imported_source_indexes.get(imported_source_file);
		if (cached !== undefined) {
			return cached;
		}
		const index: FiniteVariantSourceIndex = { members: new Map(), discriminants: new Map() };
		this._discriminated_unions.reset_source();
		const unions: ts.TypeAliasDeclaration[] = [];
		const visit = (node: ts.Node): void => {
			this._typescript.declaration_structure.enum_declaration(node).visit((declaration) => this.append_enum(declaration, index.members), () =>
					this._typescript.member_declaration.type_alias_declaration(node).visit((declaration) => this.append_type_alias(declaration, index.members, unions), () =>
							this._typescript.callable_declaration.interface_declaration(node).visit((declaration) => this._discriminated_unions.append_literals(declaration), () => undefined,),),);
			this._typescript.traversal.for_each_child(node, visit);
		};
		visit(imported_source_file);
		this._discriminated_unions.append_unions(unions, index);
		this._imported_source_indexes.set(imported_source_file, index);
		return index;
	}

	/** Responsibilities: _finite enum indexing_. **/
	private append_enum(declaration: ts.EnumDeclaration, members_by_type: FiniteVariantIndex): void {
		this._enum_index.read(declaration);
		const names = this._enum_index.members();
		if (names.size > 0) {
			members_by_type.set(declaration.name.text, names);
		}
	}

	/** Responsibilities: _finite type alias indexing_. **/
	private append_type_alias(
		declaration: ts.TypeAliasDeclaration,
		members_by_type: FiniteVariantIndex,
		union_declarations: ts.TypeAliasDeclaration[],
	): void {
		const values = this.string_union_members(declaration.type);
		if (values.size > 0) {
			members_by_type.set(declaration.name.text, values);
		}
		this._discriminated_unions.append_literals(declaration);
		this._typescript.syntax.union_type_node(declaration.type).visit(() => union_declarations.push(declaration), () => undefined,);
	}

	/** Responsibilities: _named import specifier lookup_. **/
	private import_elements(named_import: ts.ImportDeclaration): FiniteVariantImportList {
		const clause = named_import.importClause;
		if (clause === undefined || clause.namedBindings === undefined) {
			return [];
		}
		return this._typescript.module_import.named_imports(clause.namedBindings).visit((named_imports) => [...named_imports.elements], () => [],);
	}

	/** Responsibilities: _imported symbol name resolution_. **/
	private imported_symbol(element: ts.ImportSpecifier): string {
		if (element.propertyName === undefined) {
			return element.name.text;
		}
		return element.propertyName.text;
	}

	/** Responsibilities: _named import declarations_. **/
	private imported_names(symbol_import: ts.ImportDeclaration): FiniteVariantImportNames {
		const names: FiniteVariantImportNames = new Map();
		for (const element of this.import_elements(symbol_import)) {
			names.set(element.name.text, this.imported_symbol(element));
		}
		return names;
	}

	/** Responsibilities: _imported source index lookup_. **/
	private imported_index(
		module_import: ts.ImportDeclaration,
		importing_file: ts.SourceFile,
		rule_context: RuleContextContract,
	): FiniteVariantSourceIndex {
		const index: FiniteVariantSourceIndex = { members: new Map(), discriminants: new Map() };
		return this._typescript.syntax.string_literal(module_import.moduleSpecifier).visit((module_specifier) => {
				const imported_file = rule_context
					.state()
					.analysis.module_resolver.module_symbol(importing_file.fileName, module_specifier.text);
				const source_resolver = rule_context.state().analysis.source_resolver;
				if (!source_resolver.contains_source_file(imported_file)) {
					return index;
				}
				return this.source_members(source_resolver.source_file(imported_file));
			}, () => index,);
	}

	/** Responsibilities: _finite type member indexing_. **/
	private append_import(
		import_candidate: ts.ImportDeclaration,
		importing_file: ts.SourceFile,
		rule_context: RuleContextContract,
	): void {
		const names = this.imported_names(import_candidate);
		const imported_index = this.imported_index(import_candidate, importing_file, rule_context);
		for (const [local_name, imported_name] of names) {
			const values = imported_index.members.get(imported_name);
			if (values !== undefined) {
				this._members_index.set(local_name, values);
			}
			const discriminant = imported_index.discriminants.get(imported_name);
			if (discriminant !== undefined) {
				this._discriminants_index.set(local_name, discriminant);
			}
		}
	}

	/** Responsibilities: _finite declaration index initialization_. **/
	public constructor(
		discriminated_unions: FiniteVariantDiscriminatedUnionIndexContract,
		enum_index: FiniteVariantEnumIndexContract,
		typescript: TypeScriptModuleAdapterDependencies,
	) {
		this._typescript = typescript;
		this._members_index = new Map();
		this._discriminants_index = new Map();
		this._members_by_type = this._members_index;
		this._discriminants_by_type = this._discriminants_index;
		this._imported_source_indexes = new WeakMap();
		this._enum_index = enum_index;
		this._discriminated_unions = discriminated_unions;
	}

	/** Responsibilities: _local type index_. **/
	public append_local(nodes: readonly ts.Node[]): void {
		this._members_index.clear();
		this._discriminants_index.clear();
		const index: FiniteVariantSourceIndex = {
			members: this._members_index,
			discriminants: this._discriminants_index,
		};
		this._discriminated_unions.reset_source();
		const unions: ts.TypeAliasDeclaration[] = [];
		for (const node of nodes) {
			this._typescript.declaration_structure.enum_declaration(node).visit((declaration) => this.append_enum(declaration, index.members), () =>
					this._typescript.member_declaration.type_alias_declaration(node).visit((declaration) => this.append_type_alias(declaration, index.members, unions), () =>
							this._typescript.callable_declaration.interface_declaration(node).visit((declaration) => this._discriminated_unions.append_literals(declaration), () => undefined,),),);
		}
		this._discriminated_unions.append_unions(unions, index);
	}

	/** Responsibilities: _imported type index_. **/
	public append_imports(import_source_file: ts.SourceFile, context: RuleContextContract): void {
		for (const import_candidate of import_source_file.statements) {
			this._typescript.module_import.import_declaration(import_candidate).visit((declaration) => this.append_import(declaration, import_source_file, context), () => undefined,);
		}
	}
}
