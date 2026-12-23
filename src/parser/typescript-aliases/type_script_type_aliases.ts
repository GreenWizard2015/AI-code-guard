import type { TypeScriptAstTypeNodeAdapterProtocol } from "src/project_protocols";
import type {
	TypeScriptAstAdapterDependencies,
	TypeScriptAstTraversalAdapterProtocol,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptModuleDeclarationStructureAdapterProtocol,
	TypeScriptModuleMemberDeclarationAdapterProtocol,
} from "src/type_script_module_match_adapter_protocols";
import type { TypeScriptTypeAliasesContract } from "src/typescript_runtime_protocols";
import ts from "typescript";

/** Responsibilities: _local type alias collection_, _alias name resolution_. **/
export class TypeScriptTypeAliases implements TypeScriptTypeAliasesContract {
	private readonly _aliases: Map<string, string>;
	private readonly _keyword_type_kinds: Set<ts.SyntaxKind>;
	private readonly _type_operator_adapter: TypeScriptModuleDeclarationStructureAdapterProtocol;
	private readonly _type_node_adapter: TypeScriptAstTypeNodeAdapterProtocol;
	private readonly _member_declaration_adapter: TypeScriptModuleMemberDeclarationAdapterProtocol;
	private readonly _traversal_adapter: TypeScriptAstTraversalAdapterProtocol;

	/** Responsibilities: _type alias target text_. **/
	private alias_target_text(type_node: ts.TypeNode): string {
		if (this._type_node_adapter.is_type_reference(type_node)) {
			return type_node.getText();
		}
		if (this._keyword_type_kinds.has(type_node.kind)) {
			return type_node.getText();
		}
		if (this._type_node_adapter.is_array_type(type_node)) {
			return type_node.getText();
		}
		return this._type_operator_adapter.type_operator_node(type_node).visit(
			(operator_node) => {
				if (operator_node.operator === ts.SyntaxKind.ReadonlyKeyword) {
					return operator_node.getText();
				}
				return "";
			},
			() => "",
		);
	}

	/** Responsibilities: _resolution type alias target_. **/
	private alias_target(statement: ts.Statement): string {
		return this._member_declaration_adapter.type_alias_declaration(statement).visit(
			(declaration) => this.alias_target_text(declaration.type),
			() => "",
		);
	}

	/** Responsibilities: _collection nested type aliases_. **/
	private append_alias_declarations(root: ts.Node, declarations: ts.TypeAliasDeclaration[]): void {
		const pending = [root];
		while (pending.length > 0) {
			const node = pending.pop();
			if (node === undefined) {
				continue;
			}
			this._member_declaration_adapter.type_alias_declaration(node).visit(
				(declaration) => {
					declarations.push(declaration);
					return undefined;
				},
				() => undefined,
			);
			this._traversal_adapter.for_each_child(node, (child) => {
				pending.push(child);
			});
		}
	}

	/** Responsibilities: _type alias insertion_. **/
	private append_alias(declaration: ts.TypeAliasDeclaration): void {
		const target = this.alias_target(declaration);
		if (target !== "") {
			this._aliases.set(declaration.name.text, target);
		}
	}

	/** Responsibilities: _type alias collection_. **/
	private collect_node(root: ts.Node): void {
		const declarations: ts.TypeAliasDeclaration[] = [];
		this.append_alias_declarations(root, declarations);
		for (let index = declarations.length - 1; index >= 0; index -= 1) {
			const declaration = declarations[index];
			if (declaration !== undefined) {
				this.append_alias(declaration);
			}
		}
	}

	/** Responsibilities: _collection aliases from source_. **/
	/** Responsibilities: _field initialization_. **/
	public constructor(ast_adapters: TypeScriptAstAdapterDependencies) {
		this._type_operator_adapter = ast_adapters.typescript.declaration_structure;
		this._type_node_adapter = ast_adapters.module_analysis.type_nodes;
		this._member_declaration_adapter = ast_adapters.typescript.member_declaration;
		this._traversal_adapter = ast_adapters.compiler.traversal;
		this._aliases = new Map<string, string>();
		this._keyword_type_kinds = new Set([
			ts.SyntaxKind.StringKeyword,
			ts.SyntaxKind.NumberKeyword,
			ts.SyntaxKind.AnyKeyword,
			ts.SyntaxKind.UnknownKeyword,
			ts.SyntaxKind.ObjectKeyword,
		]);
	}
	/** Responsibilities: _public operation_. **/
	public collect(source_file: ts.SourceFile): void {
		this._aliases.clear();
		this.collect_node(source_file);
	}

	/** Responsibilities: _indexed type alias collection_. **/
	public collect_indexed(type_aliases: readonly ts.TypeAliasDeclaration[]): void {
		this._aliases.clear();
		for (const declaration of type_aliases) {
			this.append_alias(declaration);
		}
	}

	/** Responsibilities: _resolution aliases transitively_. **/
	public resolve(name: string): string {
		let current = name;
		const visited = new Set<string>();
		while (!visited.has(current)) {
			visited.add(current);
			const target = this._aliases.get(current);
			if (target === undefined) {
				return current;
			}
			current = target;
		}
		return current;
	}
}
