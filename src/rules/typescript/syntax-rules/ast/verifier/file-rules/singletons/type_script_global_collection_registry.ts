import { TypeScriptGlobalCollectionReference } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/singletons/type_script_global_collection_reference";
import type {
	TypeScriptAstAdapterDependencies,
	TypeScriptModuleAdapterDependencies,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptVariableDeclarationIndexContract } from "src/typescript_analysis_protocols";
import type {
	TypeScriptGlobalCollectionReferenceContract,
	TypeScriptGlobalCollectionRegistryContract,
} from "src/typescript_analysis_types";
import type { TypeScriptVariableBindingContract } from "src/typescript_analysis_types";
import type ts from "typescript";

/** Responsibilities: _module collection declarations_, _binding identity lookup_. **/
export class TypeScriptGlobalCollectionRegistry implements TypeScriptGlobalCollectionRegistryContract {
	private readonly _collection_types: ReadonlySet<string>;
	private readonly _collections: Map<string, number>;
	private readonly _collection_bindings: Map<string, ts.VariableDeclaration>;
	private readonly _collection_aliases: Map<string, string>;
	private readonly _variable_bindings: WeakMap<ts.SourceFile, TypeScriptVariableBindingContract>;
	private readonly _variable_declaration_index: TypeScriptVariableDeclarationIndexContract;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _collection initializer classification_. **/
	private collection_initializer(node: ts.Expression): boolean {
		if (this._typescript.binding_analysis.collection_literal(node)) {
			return true;
		}
		return this._typescript.binding_analysis.new_identifier_expression(node).visit(
			(new_expression) => this._collection_types.has(new_expression.constructor_name().text),
			() => false,
		);
	}

	/** Responsibilities: _collection alias resolution_. **/
	private collection_name(query_name: string): string {
		let current = query_name;
		const visited = new Set<string>();
		while (!visited.has(current)) {
			visited.add(current);
			if (this._collections.has(current)) {
				return current;
			}
			const target = this._collection_aliases.get(current);
			if (target === undefined) {
				return "";
			}
			current = target;
		}
		return "";
	}

	/** Responsibilities: _collection declaration indexing_. **/
	private append_declaration(variable_declaration: ts.VariableDeclaration, position: number): void {
		if (variable_declaration.initializer === undefined) {
			return;
		}
		const name = this.declaration_name(variable_declaration);
		if (name.length === 0) {
			return;
		}
		if (this.collection_initializer(variable_declaration.initializer)) {
			this._collections.set(name, position);
			this._collection_bindings.set(name, variable_declaration);
			return;
		}
		this.append_alias_declaration(variable_declaration, name);
	}

	/** Responsibilities: _collection declaration name_. **/
	private declaration_name(binding_declaration: ts.VariableDeclaration): string {
		return this._typescript.syntax.identifier(binding_declaration.name).visit(
			(identifier) => identifier.text,
			() => "",
		);
	}

	/** Responsibilities: _collection alias declaration indexing_. **/
	private append_alias_declaration(alias_declaration: ts.VariableDeclaration, alias_name: string): void {
		this._typescript.binding_analysis.const_identifier_alias(alias_declaration).visit(
			(alias) => {
				this._collection_aliases.set(alias_name, alias.initializer().text);
				this._collection_bindings.set(alias_name, alias_declaration);
			},
			() => undefined,
		);
	}

	/** Responsibilities: _declaration binding verification_. **/
	private declaration_binding(query: TypeScriptGlobalCollectionReferenceContract, collection: string): string {
		const expected = this._collection_bindings.get(query.name());
		if (expected === undefined) {
			return "";
		}
		const bindings = query.variable_bindings(this._variable_bindings, this._variable_declaration_index);
		if (!query.matches_declaration(bindings, expected)) {
			return "";
		}
		return collection;
	}

	/** Responsibilities: _collection registry initialization_. **/
	public constructor(
		variable_declaration_index: TypeScriptVariableDeclarationIndexContract,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._collection_types = new Set(["Map", "Set", "WeakMap", "WeakSet"]);
		this._collections = new Map<string, number>();
		this._collection_bindings = new Map<string, ts.VariableDeclaration>();
		this._collection_aliases = new Map<string, string>();
		this._variable_bindings = new WeakMap<ts.SourceFile, TypeScriptVariableBindingContract>();
		this._variable_declaration_index = variable_declaration_index;
		this._ast_adapters = ast_adapters;
		this._typescript = ast_adapters.typescript;
	}

	/** Responsibilities: _collection declaration accumulation_. **/
	public append_collection_declarations(statement: ts.VariableStatement, source_file: ts.SourceFile): void {
		if (statement.parent !== source_file) {
			return;
		}
		const position = statement.getStart(source_file);
		for (const declaration of statement.declarationList.declarations) {
			this.append_declaration(declaration, position);
		}
	}

	/** Responsibilities: _collection source reset_. **/
	public reset_source(): void {
		this._collections.clear();
		this._collection_bindings.clear();
		this._collection_aliases.clear();
	}

	/** Responsibilities: _collection reporting line_. **/
	public reported_line(collection_name: string, source_file: ts.SourceFile): number {
		const position = this._collections.get(collection_name);
		if (position === undefined) {
			return 0;
		}
		return source_file.getLineAndCharacterOfPosition(position).line + 1;
	}

	/** Responsibilities: _collection binding resolution_. **/
	public binding(reference: ts.Identifier): string {
		const query = new TypeScriptGlobalCollectionReference(reference, this._ast_adapters);
		const collection = this.collection_name(query.name());
		if (!collection) {
			return "";
		}
		if (query.parameter_shadowed()) {
			return "";
		}
		return this.declaration_binding(query, collection);
	}
}
