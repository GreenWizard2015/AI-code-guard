import { TypeScriptVariableDeclarationIndex } from "src/linting/type_script_variable_declaration_index";
import { TypeScriptGlobalCollectionReference } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/singletons/type_script_global_collection_reference";
import type {
	TypeScriptGlobalCollectionReferenceContract,
	TypeScriptGlobalCollectionRegistryContract,
} from "src/rules/typescript/syntax-rules/types";
import type { TypeScriptVariableDeclarationIndexContract } from "src/typescript_analysis_protocols";
import type { TypeScriptVariableBindingContract } from "src/typescript_analysis_types";
import ts from "typescript";

/** Responsibilities: _module collection declarations_, _binding identity lookup_. **/
export class TypeScriptGlobalCollectionRegistry implements TypeScriptGlobalCollectionRegistryContract {
	private readonly _collection_types: ReadonlySet<string>;
	private readonly _collections: Map<string, number>;
	private readonly _collection_bindings: Map<string, ts.VariableDeclaration>;
	private readonly _collection_aliases: Map<string, string>;
	private readonly _variable_bindings: WeakMap<ts.SourceFile, TypeScriptVariableBindingContract>;
	private readonly _variable_declaration_index: TypeScriptVariableDeclarationIndexContract;

	/** Responsibilities: _collection initializer classification_. **/
	private collection_initializer(node: ts.Expression): boolean {
		if (ts.isArrayLiteralExpression(node) || ts.isObjectLiteralExpression(node)) {
			return true;
		}
		if (!ts.isNewExpression(node) || !ts.isIdentifier(node.expression)) {
			return false;
		}
		return this._collection_types.has(node.expression.text);
	}

	/** Responsibilities: _collection alias resolution_. **/
	private collection_name(name: string): string {
		let current = name;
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
	private append_declaration(declaration: ts.VariableDeclaration, position: number): void {
		if (!ts.isIdentifier(declaration.name) || declaration.initializer === undefined) {
			return;
		}
		const name = declaration.name.text;
		if (this.collection_initializer(declaration.initializer)) {
			this._collections.set(name, position);
			this._collection_bindings.set(name, declaration);
			return;
		}
		if ((declaration.parent.flags & ts.NodeFlags.Const) === 0 || !ts.isIdentifier(declaration.initializer)) {
			return;
		}
		this._collection_aliases.set(name, declaration.initializer.text);
		this._collection_bindings.set(name, declaration);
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
	public constructor() {
		this._collection_types = new Set(["Map", "Set", "WeakMap", "WeakSet"]);
		this._collections = new Map<string, number>();
		this._collection_bindings = new Map<string, ts.VariableDeclaration>();
		this._collection_aliases = new Map<string, string>();
		this._variable_bindings = new WeakMap<ts.SourceFile, TypeScriptVariableBindingContract>();
		this._variable_declaration_index = new TypeScriptVariableDeclarationIndex();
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
	public reported_line(name: string, source_file: ts.SourceFile): number {
		const position = this._collections.get(name);
		if (position === undefined) {
			return 0;
		}
		return source_file.getLineAndCharacterOfPosition(position).line + 1;
	}

	/** Responsibilities: _collection binding resolution_. **/
	public binding(reference: ts.Identifier): string {
		const query = new TypeScriptGlobalCollectionReference(reference);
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
