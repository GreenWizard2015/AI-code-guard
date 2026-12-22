import type {
	TypeScriptAstAdapterDependencies,
	TypeScriptAstTraversalAdapterProtocol,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstMemberDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type { TypeScriptStringKeyNameCollectionContract } from "src/parser/typescript-aliases/protocols";
import ts from "typescript";

/** Responsibilities: _string key declarations_, _transitive string aliases_. **/
export class TypeScriptStringKeyNameCollection implements TypeScriptStringKeyNameCollectionContract {
	private readonly _collected_names: Set<string>;
	private readonly _expression_shapes: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _declaration_members: TypeScriptAstMemberDeclarationAdapterProtocol;
	private readonly _child_traversal: TypeScriptAstTraversalAdapterProtocol;

	/** Responsibilities: _string declaration-name storage_. **/
	private append_typed_name(typed_name: ts.Node, declared_type: ts.TypeNode): void {
		if (!this._expression_shapes.is_identifier(typed_name)) {
			return;
		}
		if (declared_type.kind !== ts.SyntaxKind.StringKeyword) {
			return;
		}
		this._collected_names.add(typed_name.text);
	}

	/** Responsibilities: _parameter string key_. **/
	private append_parameter_type(parameter: ts.ParameterDeclaration): void {
		if (parameter.type !== undefined) {
			this.append_typed_name(parameter.name, parameter.type);
		}
	}

	/** Responsibilities: _variable string key_. **/
	private append_variable_type(variable: ts.VariableDeclaration): void {
		if (variable.type !== undefined) {
			this.append_typed_name(variable.name, variable.type);
		}
	}

	/** Responsibilities: _property string key_. **/
	private append_property_type(property: ts.PropertyDeclaration): void {
		if (property.type !== undefined) {
			this.append_typed_name(property.name, property.type);
		}
	}

	/** Responsibilities: _property signature string key_. **/
	private append_signature_type(property: ts.PropertySignature): void {
		if (property.type !== undefined) {
			this.append_typed_name(property.name, property.type);
		}
	}

	/** Responsibilities: _string alias declaration_. **/
	private append_alias_declaration(declaration: ts.VariableDeclaration): boolean {
		if (!this._expression_shapes.is_identifier(declaration.name)) {
			return false;
		}
		if (declaration.initializer === undefined) {
			return false;
		}
		if (!this._expression_shapes.is_identifier(declaration.initializer)) {
			return false;
		}
		const source_name = declaration.initializer.text;
		const alias_name = declaration.name.text;
		if (!this._collected_names.has(source_name) || this._collected_names.has(alias_name)) {
			return false;
		}
		this._collected_names.add(alias_name);
		return true;
	}

	/** Responsibilities: _declaration type dispatch_. **/
	private append_declaration_type(node: ts.Node): void {
		if (this._declaration_members.is_parameter(node)) {
			this.append_parameter_type(node);
			return;
		}
		if (this._declaration_members.is_variable_declaration(node)) {
			this.append_variable_type(node);
			return;
		}
		if (this._declaration_members.is_property_declaration(node)) {
			this.append_property_type(node);
			return;
		}
		if (this._declaration_members.is_property_signature(node)) {
			this.append_signature_type(node);
		}
	}

	/** Responsibilities: _alias expansion step_. **/
	private alias_pass(source_file: ts.SourceFile): boolean {
		let changed = false;
		const pending: ts.Node[] = [source_file];
		while (pending.length > 0) {
			const node = pending.pop();
			if (node === undefined) {
				continue;
			}
			if (this._declaration_members.is_variable_declaration(node)) {
				if (this.append_alias_declaration(node)) {
					changed = true;
				}
			}
			this._child_traversal.for_each_child(node, (child) => {
				pending.push(child);
			});
		}
		return changed;
	}

	/** Responsibilities: _declaration child traversal_. **/
	private append_children(node: ts.Node, pending: ts.Node[]): void {
		const children: ts.Node[] = [];
		this._child_traversal.for_each_child(node, (child) => {
			children.push(child);
		});
		for (let index = children.length - 1; index >= 0; index -= 1) {
			const child = children[index];
			if (child !== undefined) {
				pending.push(child);
			}
		}
	}

	/** Responsibilities: _string key collection initialization_. **/
	public constructor(ast_adapters: TypeScriptAstAdapterDependencies) {
		const names = new Set<string>();
		this._collected_names = names;
		this._expression_shapes = ast_adapters.expressions.shape;
		this._declaration_members = ast_adapters.declarations.members;
		this._child_traversal = ast_adapters.compiler.traversal;
	}

	/** Responsibilities: _string key name collection_. **/
	public collect(source_file: ts.SourceFile): void {
		const pending: ts.Node[] = [source_file];
		while (pending.length > 0) {
			const node = pending.pop();
			if (node === undefined) {
				continue;
			}
			this.append_declaration_type(node);
			this.append_children(node, pending);
		}
		let aliases_changed: boolean;
		do {
			aliases_changed = this.alias_pass(source_file);
		} while (aliases_changed);
	}

	/** Responsibilities: _string key membership_. **/
	public contains(name: ts.Node): boolean {
		if (!this._expression_shapes.is_identifier(name)) {
			return false;
		}
		return this._collected_names.has(name.text);
	}
}
