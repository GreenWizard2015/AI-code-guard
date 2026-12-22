import { TypeScriptTypeNode } from "src/model/typescript/type_script_type_node";
import type { TypeScriptAstTypeNodeAdapterProtocol } from "src/project_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstTraversalAdapterProtocol } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstMemberDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _primitive property lookup_, _property type classification_. **/
export class PrimitivePropertySearch {
	private readonly _source_file: ts.SourceFile;
	private readonly _property_name: string;
	private readonly _member_declarations: TypeScriptAstMemberDeclarationAdapterProtocol;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _traversal: TypeScriptAstTraversalAdapterProtocol;
	private readonly _type_nodes: TypeScriptAstTypeNodeAdapterProtocol;

	/** Responsibilities: _property signature type classification_. **/
	private matches_property_signature(node: ts.PropertySignature): boolean {
		if (!this._expression_shape.is_identifier(node.name)) {
			return false;
		}
		if (node.name.text !== this._property_name) {
			return false;
		}
		if (node.type === undefined) {
			return false;
		}
		const type_node = new TypeScriptTypeNode(node.type, this._type_nodes);
		return type_node.primitive();
	}

	/** Responsibilities: _property declaration type classification_. **/
	private matches_property_declaration(node: ts.PropertyDeclaration): boolean {
		if (!this._expression_shape.is_identifier(node.name)) {
			return false;
		}
		if (node.name.text !== this._property_name) {
			return false;
		}
		if (node.type === undefined) {
			return false;
		}
		const type_node = new TypeScriptTypeNode(node.type, this._type_nodes);
		return type_node.primitive();
	}

	/** Responsibilities: _property lookup initialization_. **/
	public constructor(
		source_file: ts.SourceFile,
		property_name: string,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._source_file = source_file;
		this._property_name = property_name;
		this._member_declarations = ast_adapters.declarations.members;
		this._expression_shape = ast_adapters.expressions.shape;
		this._traversal = ast_adapters.compiler.traversal;
		this._type_nodes = ast_adapters.module_analysis.type_nodes;
	}

	/** Responsibilities: _primitive property candidate_. **/
	public matches(node: ts.Node): boolean {
		if (this._member_declarations.is_property_signature(node)) {
			return this.matches_property_signature(node);
		}
		if (this._member_declarations.is_property_declaration(node)) {
			return this.matches_property_declaration(node);
		}
		return false;
	}

	/** Responsibilities: _primitive property existence_. **/
	public find(): boolean {
		let found = false;
		const visit = (node: ts.Node): void => {
			if (found) {
				return;
			}
			if (this.matches(node)) {
				found = true;
				return;
			}
			this._traversal.for_each_child(node, visit);
		};
		visit(this._source_file);
		return found;
	}
}
