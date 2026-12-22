import type { SourceFileResolverContract } from "src/core/project-source/types";
import type { BooleanTypeAliasLookup, BooleanTypeAliasResolution } from "src/model/ast/callables/types";
import type { ModuleBindingAdapterProtocol } from "src/project_protocols";
import type { TypeScriptAstTypeNodeAdapterProtocol } from "src/project_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstNamedDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstExpressionLiteralAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type { TypeScriptModuleExportsContract } from "src/type_script_module_protocols";
import ts from "typescript";

/** Responsibilities: _boolean type alias resolution_, _imported type ownership_. **/
export class TypeScriptBooleanTypeAliases {
	private readonly _source_resolver: SourceFileResolverContract;
	private readonly _module_resolver: TypeScriptModuleExportsContract;
	private readonly _module_bindings: ModuleBindingAdapterProtocol;
	private readonly _named_declarations: TypeScriptAstNamedDeclarationAdapterProtocol;
	private readonly _expression_literals: TypeScriptAstExpressionLiteralAdapterProtocol;
	private readonly _type_nodes: TypeScriptAstTypeNodeAdapterProtocol;

	/** Responsibilities: _local alias declarations_. **/
	private local_aliases(local_lookup: BooleanTypeAliasLookup): ts.TypeAliasDeclaration[] {
		const declarations: ts.TypeAliasDeclaration[] = [];
		for (const statement of local_lookup.source_file.statements) {
			if (!this._named_declarations.is_type_alias(statement)) {
				continue;
			}
			if (statement.name.text === local_lookup.name) {
				declarations.push(statement);
			}
		}
		return declarations;
	}

	/** Responsibilities: _named import bindings_. **/
	private imported_bindings(
		binding_statement: ts.ImportDeclaration,
		binding_lookup: BooleanTypeAliasLookup,
	): ts.ImportSpecifier[] {
		const import_clause = binding_statement.importClause;
		if (import_clause === undefined) {
			return [];
		}
		const named_bindings = import_clause.namedBindings;
		if (named_bindings === undefined || !this._module_bindings.is_named_imports(named_bindings)) {
			return [];
		}
		return named_bindings.elements.filter((binding) => binding.name.text === binding_lookup.name);
	}

	/** Responsibilities: _import module paths_. **/
	private imported_module_paths(module_owner: ts.SourceFile, source_statement: ts.ImportDeclaration): string[] {
		const module_specifier = source_statement.moduleSpecifier;
		if (!this._expression_literals.is_string_literal(module_specifier)) {
			return [];
		}
		const module_path = this._module_resolver.module_symbol(module_owner.fileName, module_specifier.text);
		if (module_path.length === 0) {
			return [];
		}
		return [module_path];
	}

	/** Responsibilities: _imported alias targets_. **/
	private imported_alias_targets(
		module_path: string,
		import_binding: ts.ImportSpecifier,
	): BooleanTypeAliasResolution[] {
		const imported_name = import_binding.propertyName;
		let resolved_name = import_binding.name.text;
		if (imported_name !== undefined) {
			resolved_name = imported_name.text;
		}
		const resolved = this._module_resolver.resolve({ file: module_path, name: resolved_name });
		if (resolved.file.length === 0 || !this._source_resolver.contains_source_file(resolved.file)) {
			return [];
		}
		const declaration_file = this._source_resolver.source_file(resolved.file);
		const declarations = this.local_aliases({ source_file: declaration_file, name: resolved.name });
		return declarations.map((declaration) => ({ source_file: declaration_file, declaration }));
	}

	/** Responsibilities: _statement alias targets_. **/
	private statement_alias_targets(
		statement_lookup: BooleanTypeAliasLookup,
		import_statement: ts.ImportDeclaration,
	): BooleanTypeAliasResolution[] {
		const targets: BooleanTypeAliasResolution[] = [];
		const bindings = this.imported_bindings(import_statement, statement_lookup);
		for (const binding of bindings) {
			const module_paths = this.imported_module_paths(statement_lookup.source_file, import_statement);
			for (const module_path of module_paths) {
				targets.push(...this.imported_alias_targets(module_path, binding));
			}
		}
		return targets;
	}

	/** Responsibilities: _imported alias resolution_. **/
	private imported_alias_resolutions(import_lookup: BooleanTypeAliasLookup): BooleanTypeAliasResolution[] {
		for (const statement of import_lookup.source_file.statements) {
			if (!this._module_bindings.is_import_declaration(statement)) {
				continue;
			}
			const targets = this.statement_alias_targets(import_lookup, statement);
			if (targets.length > 0) {
				return targets;
			}
		}
		return [];
	}

	/** Responsibilities: _local and imported aliases_. **/
	private alias_resolutions(alias_lookup: BooleanTypeAliasLookup): BooleanTypeAliasResolution[] {
		const local_declarations = this.local_aliases(alias_lookup);
		if (local_declarations.length > 0) {
			return local_declarations.map((declaration) => ({
				source_file: alias_lookup.source_file,
				declaration,
			}));
		}
		return this.imported_alias_resolutions(alias_lookup);
	}

	/** Responsibilities: _boolean alias classification_. **/
	private boolean_alias_classification(resolution: BooleanTypeAliasResolution, visited: Set<string>): boolean {
		if (resolution.declaration.type.kind === ts.SyntaxKind.BooleanKeyword) {
			return true;
		}
		const alias_type = resolution.declaration.type;
		if (!this._type_nodes.is_type_reference(alias_type)) {
			return false;
		}
		if (this._type_nodes.is_qualified_name(alias_type.typeName)) {
			return false;
		}
		return this.resolves_boolean({ source_file: resolution.source_file, name: alias_type.typeName.text }, visited);
	}

	/** Responsibilities: _recursive boolean alias classification_. **/
	private resolves_boolean(recursive_lookup: BooleanTypeAliasLookup, visited: Set<string>): boolean {
		const key = `${recursive_lookup.source_file.fileName}:${recursive_lookup.name}`;
		if (visited.has(key)) {
			return false;
		}
		visited.add(key);
		const resolutions = this.alias_resolutions(recursive_lookup);
		for (const resolution of resolutions) {
			return this.boolean_alias_classification(resolution, visited);
		}
		return false;
	}

	/** Responsibilities: _resolver initialization_. **/
	public constructor(
		source_resolver: SourceFileResolverContract,
		module_resolver: TypeScriptModuleExportsContract,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._source_resolver = source_resolver;
		this._module_resolver = module_resolver;
		this._module_bindings = ast_adapters.module_analysis.module_bindings;
		this._named_declarations = ast_adapters.declarations.named;
		this._expression_literals = ast_adapters.expressions.literals;
		this._type_nodes = ast_adapters.module_analysis.type_nodes;
	}

	/** Responsibilities: _boolean parameter classification_. **/
	public boolean_type(type_node: ts.TypeNode, origin: ts.SourceFile): boolean {
		if (type_node.kind === ts.SyntaxKind.BooleanKeyword) {
			return true;
		}
		if (!this._type_nodes.is_type_reference(type_node)) {
			return false;
		}
		if (this._type_nodes.is_qualified_name(type_node.typeName)) {
			return false;
		}
		return this.resolves_boolean({ source_file: origin, name: type_node.typeName.text }, new Set());
	}

	/** Responsibilities: _parameter type normalization_. **/
	public normalized_type(parameter_type: ts.TypeNode, source: ts.SourceFile): string {
		if (this.boolean_type(parameter_type, source)) {
			return "boolean";
		}
		return parameter_type.getText(source);
	}
}
