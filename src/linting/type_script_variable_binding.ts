import type { PreferredVariableDeclaration } from "src/linting/types";
import { TypeScriptTypeNode } from "src/model/typescript/type_script_type_node";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstMemberDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type {
	TypeScriptTypeNodeContract,
	TypeScriptVariableDeclarationIndexContract,
} from "src/typescript_analysis_protocols";
import type { TypeScriptVariableBindingContract } from "src/typescript_analysis_types";
import type { VisibleVariableDeclarationQuery } from "src/typescript_analysis_types";
import type ts from "typescript";

/** Responsibilities: _lexical scope resolution_, _visible declaration lookup_. **/
export class TypeScriptVariableBinding implements TypeScriptVariableBindingContract {
	private readonly _source_file: ts.SourceFile;
	private readonly _type_nodes: Map<ts.TypeNode, TypeScriptTypeNodeContract>;
	private readonly _declaration_index: TypeScriptVariableDeclarationIndexContract;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;
	private readonly _member_declarations: TypeScriptAstMemberDeclarationAdapterProtocol;

	/** Responsibilities: _iteration scope classification_. **/
	private is_iteration_scope(scope_candidate: ts.Node): boolean {
		const { loops } = this._ast_adapters.statements;
		if (loops.is_for_statement(scope_candidate) || loops.is_for_in(scope_candidate)) {
			return true;
		}
		return loops.is_for_of(scope_candidate);
	}

	/** Responsibilities: _lexical scope classification_. **/
	private is_scope(scope_candidate: ts.Node): boolean {
		const { named } = this._ast_adapters.declarations;
		const { loops } = this._ast_adapters.statements;
		if (named.is_source_file(scope_candidate) || loops.is_block(scope_candidate)) {
			return true;
		}
		if (named.is_module_block(scope_candidate)) {
			return true;
		}
		if (this.is_iteration_scope(scope_candidate)) {
			return true;
		}
		return loops.is_case_block(scope_candidate);
	}

	/** Responsibilities: _resolution declaration scope_. **/
	private declaration_scope(declaration: ts.VariableDeclaration): ts.Node {
		const { named } = this._ast_adapters.declarations;
		let current: ts.Node = declaration.parent;
		while (!this.is_scope(current) && !named.is_source_file(current)) {
			current = current.parent;
		}
		return current;
	}

	/** Responsibilities: _collection reference scope chain_. **/
	private scope_chain(reference_node: ts.Node): ts.Node[] {
		const { named } = this._ast_adapters.declarations;
		const scopes: ts.Node[] = [];
		let current: ts.Node | undefined = reference_node;
		while (current !== undefined) {
			if (this.is_scope(current)) {
				scopes.push(current);
			}
			if (named.is_source_file(current)) {
				break;
			}
			current = current.parent;
		}
		return scopes;
	}

	/** Responsibilities: _resolution cached type wrapper_. **/
	private type_node(node: ts.TypeNode): TypeScriptTypeNodeContract {
		const existing = this._type_nodes.get(node);
		if (existing !== undefined) {
			return existing;
		}
		const type_node = new TypeScriptTypeNode(node, this._ast_adapters.module_analysis.type_nodes);
		this._type_nodes.set(node, type_node);
		return type_node;
	}

	/** Responsibilities: _visible declaration preference_. **/
	private declaration_preferred(
		current: ts.Node,
		candidate: ts.VariableDeclaration,
		scope_index: number,
		selected_scope: number,
	): boolean {
		if (scope_index < selected_scope) {
			return true;
		}
		const same_scope = scope_index === selected_scope;
		if (!same_scope) {
			return false;
		}
		if (!this._member_declarations.is_variable_declaration(current)) {
			return false;
		}
		return candidate.pos > current.pos;
	}

	/** Responsibilities: _nearest visible variable declaration_. **/
	private nearest_declaration(input: VisibleVariableDeclarationQuery): ts.Node {
		let selected: ts.Node = this._source_file;
		let selected_scope = input.scopes.length;
		for (const candidate of input.declarations) {
			const match = this.preferred_declaration(input, selected, selected_scope, candidate);
			if (match.found) {
				selected = match.declaration;
				selected_scope = match.scope_index;
			}
		}
		return selected;
	}

	/** Responsibilities: _visible declaration candidate selection_. **/
	private preferred_declaration(
		input: VisibleVariableDeclarationQuery,
		selected: ts.Node,
		selected_scope: number,
		candidate: ts.VariableDeclaration,
	): PreferredVariableDeclaration {
		if (candidate.pos > input.reference.pos) {
			return { found: false, declaration: selected, scope_index: selected_scope };
		}
		const scope_index = input.scopes.indexOf(this.declaration_scope(candidate));
		if (scope_index < 0 || scope_index > selected_scope) {
			return { found: false, declaration: selected, scope_index: selected_scope };
		}
		if (!this.declaration_preferred(selected, candidate, scope_index, selected_scope)) {
			return { found: false, declaration: selected, scope_index: selected_scope };
		}
		return { found: true, declaration: candidate, scope_index };
	}

	/** Responsibilities: _initialization source variable bindings_. **/
	public constructor(
		source_file: ts.SourceFile,
		declaration_index: TypeScriptVariableDeclarationIndexContract,
		ast_adapters: TypeScriptAstAdapterDependencies,
		member_declarations: TypeScriptAstMemberDeclarationAdapterProtocol,
	) {
		this._type_nodes = new Map<ts.TypeNode, TypeScriptTypeNodeContract>();
		this._declaration_index = declaration_index;
		this._source_file = source_file;
		this._ast_adapters = ast_adapters;
		this._member_declarations = member_declarations;
	}

	/** Responsibilities: _exposure visible variable declaration_. **/
	public declaration(name: string, reference: ts.Node): ts.Node {
		const declarations = this._declaration_index.declarations(this._source_file, name);
		const scopes = this.scope_chain(reference);
		return this.nearest_declaration({ declarations, scopes, reference });
	}

	/** Responsibilities: _classification visible primitive binding_. **/
	public primitive(name: string, reference: ts.Node): boolean {
		if (!this._declaration_index.declarations_present(this._source_file, name)) {
			return false;
		}
		const declaration = this.declaration(name, reference);
		if (!this._member_declarations.is_variable_declaration(declaration)) {
			return false;
		}
		if (declaration.type === undefined) {
			return false;
		}
		return this.type_node(declaration.type).primitive();
	}
}
