import type { TypeScriptInstanceStoreContract } from "src/model/protocols";
import { TypeScriptReferenceBinding } from "src/parser/type_script_reference_binding";
import type { TypeScriptAstTypeNodeAdapterProtocol } from "src/project_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type { TypeScriptCallReturnAnalysisContract } from "src/typescript_analysis_protocols";
import ts from "typescript";

/** Responsibilities: _assignment owner resolution_, _instance alias recording_. **/
export class TypeScriptInstanceAssignment {
	private readonly _instances: TypeScriptInstanceStoreContract;
	private readonly _reference_binding: TypeScriptReferenceBinding;
	private readonly _call_return_analysis: TypeScriptCallReturnAnalysisContract;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;

	/** Responsibilities: _assignment identity initialization_. **/
	public constructor(
		aliases: Map<string, string>,
		instances: TypeScriptInstanceStoreContract,
		call_return_analysis: TypeScriptCallReturnAnalysisContract,
		type_node_adapter: TypeScriptAstTypeNodeAdapterProtocol,
		expression_shape: TypeScriptAstExpressionShapeAdapterProtocol,
	) {
		this._instances = instances;
		this._reference_binding = new TypeScriptReferenceBinding(aliases, instances, type_node_adapter, expression_shape);
		this._call_return_analysis = call_return_analysis;
		this._expression_shape = expression_shape;
	}

	/** Responsibilities: _assignment owner resolution_. **/
	public owner(node: ts.BinaryExpression): string {
		const initializer = this._call_return_analysis.unwrapped_expression(node.right);
		if (this._expression_shape.is_new_expression(initializer)) {
			return this._reference_binding.new_expression_owner(initializer);
		}
		if (!this._expression_shape.is_identifier(initializer)) {
			return "";
		}
		const resolved = this._instances.instance_owner(initializer.text, node);
		if (resolved.bound) {
			return resolved.value;
		}
		return "";
	}

	/** Responsibilities: _assignment identity storage_. **/
	public append(node: ts.BinaryExpression): void {
		if (node.operatorToken.kind !== ts.SyntaxKind.EqualsToken) {
			return;
		}
		if (!this._expression_shape.is_identifier(node.left)) {
			return;
		}
		this._instances.add(node.left.text, this.owner(node), node);
	}
}
