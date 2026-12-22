import type { TypeScriptBooleanDeclarationIndexContract } from "src/typescript_analysis_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptAstCallableDeclarationAdapterProtocol,
	TypeScriptAstMemberDeclarationAdapterProtocol,
} from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstTraversalAdapterProtocol } from "src/type_script_ast_compiler_operation_adapter_protocols";
import ts from "typescript";

/** Responsibilities: _boolean property names_, _boolean callable names_. **/
export class TypeScriptBooleanDeclarationIndex implements TypeScriptBooleanDeclarationIndexContract {
	private readonly _property_names: Set<string>;
	private readonly _callable_names: Set<string>;
	private readonly _member_declarations: TypeScriptAstMemberDeclarationAdapterProtocol;
	private readonly _callable_declarations: TypeScriptAstCallableDeclarationAdapterProtocol;
	private readonly _traversal: TypeScriptAstTraversalAdapterProtocol;

	/** Responsibilities: _boolean property name collection_. **/
	private append_property(property_node: ts.Node): void {
		if (this._member_declarations.is_property_declaration(property_node)) {
			this.append_boolean_property(property_node);
			return;
		}
		if (this._member_declarations.is_property_signature(property_node)) {
			this.append_boolean_property(property_node);
		}
	}

	/** Responsibilities: _boolean property name collection_. **/
	private append_boolean_property(property_node: ts.Node): void {
		if (!this._member_declarations.is_property_declaration(property_node)) {
			if (!this._member_declarations.is_property_signature(property_node)) {
				return;
			}
		}
		const property_type = property_node.type;
		if (property_type !== undefined && property_type.kind === ts.SyntaxKind.BooleanKeyword) {
			this._property_names.add(property_node.name.getText(property_node.getSourceFile()));
		}
	}

	/** Responsibilities: _boolean callable name collection_. **/
	private append_callable(callable_node: ts.Node): void {
		if (this._callable_declarations.is_function_declaration(callable_node)) {
			this.append_boolean_callable(callable_node);
			return;
		}
		if (this._callable_declarations.is_method_declaration(callable_node)) {
			this.append_boolean_callable(callable_node);
		}
	}

	/** Responsibilities: _boolean callable name collection_. **/
	private append_boolean_callable(callable_node: ts.Node): void {
		if (!this._callable_declarations.is_function_declaration(callable_node)) {
			if (!this._callable_declarations.is_method_declaration(callable_node)) {
				return;
			}
		}
		const return_type = callable_node.type;
		const name = callable_node.name;
		if (return_type !== undefined && name !== undefined && return_type.kind === ts.SyntaxKind.BooleanKeyword) {
			this._callable_names.add(name.getText(callable_node.getSourceFile()));
		}
	}

	/** Responsibilities: _boolean declaration inventory_. **/
	private append_declaration(declaration_node: ts.Node): void {
		this.append_property(declaration_node);
		this.append_callable(declaration_node);
		this._traversal.for_each_child(declaration_node, (child) => this.append_declaration(child));
	}

	/** Responsibilities: _boolean declaration index construction_. **/
	public constructor(ast_adapters: TypeScriptAstAdapterDependencies) {
		this._property_names = new Set<string>();
		this._callable_names = new Set<string>();
		this._member_declarations = ast_adapters.declarations.members;
		this._callable_declarations = ast_adapters.declarations.callables;
		this._traversal = ast_adapters.compiler.traversal;
	}

	/** Responsibilities: _boolean property names_. **/
	public boolean_properties(): ReadonlySet<string> {
		return this._property_names;
	}

	/** Responsibilities: _boolean callable names_. **/
	public boolean_callables(): ReadonlySet<string> {
		return this._callable_names;
	}

	/** Responsibilities: _boolean declaration indexing_. **/
	public append(source_file: ts.SourceFile): void {
		for (const statement of source_file.statements) {
			this.append_declaration(statement);
		}
	}
}
