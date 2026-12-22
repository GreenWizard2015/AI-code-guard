import type { UnusedReceiverTypeIndexContract } from "src/contracts/protocols/lint_runtime_protocols";
import type { TypeScriptAstTypeNodeAdapterProtocol } from "src/project_protocols";
import type { TypeScriptAstDeclarationAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _receiver type collection_, _receiver type lookup_. **/
export class UnusedReceiverTypeCollector implements UnusedReceiverTypeIndexContract {
	private readonly _types: Map<string, string>;
	private readonly _declaration_adapters: TypeScriptAstDeclarationAdapterDependencies;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _type_nodes: TypeScriptAstTypeNodeAdapterProtocol;

	/** Responsibilities: _receiver type reference registration_. **/
	private append_type_reference(receiver_name: string, type: ts.TypeNode): void {
		if (!this._type_nodes.is_type_reference(type)) {
			return;
		}
		if (this._types.has(receiver_name)) {
			return;
		}
		if (this._expression_shape.is_identifier(type.typeName)) {
			this._types.set(receiver_name, type.typeName.text);
		}
	}

	/** Responsibilities: _declared receiver type registration_. **/
	private append_declared_type(node: ts.Node): void {
		const members = this._declaration_adapters.members;
		if (!members.is_variable_declaration(node) && !members.is_parameter(node)) {
			return;
		}
		if (this._expression_shape.is_identifier(node.name) && node.type !== undefined) {
			this.append_type_reference(node.name.text, node.type);
		}
	}

	/** Responsibilities: _receiver node indexing_, _child scheduling_. **/
	private append_node(current: ts.Node, pending_nodes: ts.Node[]): void {
		const is_variable = this._declaration_adapters.members.is_variable_declaration(current);
		const is_parameter = this._declaration_adapters.members.is_parameter(current);
		if (is_variable || is_parameter) {
			this.append_declared_type(current);
		}
		const children: ts.Node[] = [];
		current.forEachChild((child) => {
			children.push(child);
		});
		for (let index = children.length - 1; index >= 0; index -= 1) {
			const child = children[index];
			if (child !== undefined) {
				pending_nodes.push(child);
			}
		}
	}

	/** Responsibilities: _receiver collector initialization_. **/
	public constructor(
		declaration_adapters: TypeScriptAstDeclarationAdapterDependencies,
		expression_shape: TypeScriptAstExpressionShapeAdapterProtocol,
		type_nodes: TypeScriptAstTypeNodeAdapterProtocol,
	) {
		this._types = new Map<string, string>();
		this._declaration_adapters = declaration_adapters;
		this._expression_shape = expression_shape;
		this._type_nodes = type_nodes;
	}

	/** Responsibilities: _receiver type collection_. **/
	public collect(source_file: ts.SourceFile): void {
		const pending_nodes: ts.Node[] = [source_file];
		while (pending_nodes.length > 0) {
			const node = pending_nodes.pop();
			if (node === undefined) {
				continue;
			}
			this.append_node(node, pending_nodes);
		}
	}

	/** Responsibilities: _receiver type lookup_. **/
	public type(receiver_name: string): string {
		const receiver_type = this._types.get(receiver_name);
		if (receiver_type === undefined) {
			return "";
		}
		return receiver_type;
	}
}
