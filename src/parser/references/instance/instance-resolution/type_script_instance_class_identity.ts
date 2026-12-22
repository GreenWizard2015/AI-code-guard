import type { TypeScriptInstanceFilesContract } from "src/model/protocols";
import type {
	TypeScriptInstanceFileDeclarationAdapters,
	TypeScriptInstanceFileExpressionAdapters,
	TypeScriptInstanceFileIdentityAdapters,
} from "src/parser/references/instance/instance-resolution/types";
import type { TypeScriptAstTypeNodeAdapterProtocol } from "src/project_protocols";
import type ts from "typescript";

/** Responsibilities: _initializer class resolution_, _assignment class identity lookup_. **/
export class TypeScriptInstanceClassIdentity {
	private readonly _instance_files: TypeScriptInstanceFilesContract;
	private readonly _expressions: TypeScriptInstanceFileExpressionAdapters;
	private readonly _declarations: TypeScriptInstanceFileDeclarationAdapters;
	private readonly _type_nodes: TypeScriptAstTypeNodeAdapterProtocol;

	/** Responsibilities: _transparent initializer normalization_. **/
	private next_initializer(expression: ts.Expression): ts.Expression {
		if (this._expressions.wrappers.is_parenthesized_expression(expression)) {
			return expression.expression;
		}
		if (this._expressions.wrappers.is_as_expression(expression)) {
			return expression.expression;
		}
		if (this._expressions.wrappers.is_satisfies_expression(expression)) {
			return expression.expression;
		}
		if (this._expressions.wrappers.is_type_assertion(expression)) {
			return expression.expression;
		}
		return expression;
	}

	/** Responsibilities: _transparent initializer unwrapping_. **/
	private unwrapped_initializer(expression: ts.Expression): ts.Expression {
		let current = expression;
		while (true) {
			const next = this.next_initializer(current);
			if (next === current) {
				return current;
			}
			current = next;
		}
	}

	/** Responsibilities: _typed declaration class resolution_. **/
	private typed_name(node: ts.Node): string {
		if (this._declarations.members.is_variable_declaration(node)) {
			if (node.type === undefined) {
				return "";
			}
			return this.type_reference_name(node.type);
		}
		if (this._declarations.members.is_parameter(node)) {
			if (node.type === undefined) {
				return "";
			}
			return this.type_reference_name(node.type);
		}
		return "";
	}

	/** Responsibilities: _type reference class name_. **/
	private type_reference_name(type: ts.TypeNode): string {
		if (!this._type_nodes.is_type_reference(type)) {
			return "";
		}
		const type_name = type.typeName;
		if (!this._expressions.shape.is_identifier(type_name)) {
			return "";
		}
		return type_name.text;
	}

	/** Responsibilities: _initializer class name resolution_. **/
	private initializer_class_name(node: ts.VariableDeclaration): string {
		if (node.initializer === undefined) {
			return "";
		}
		const unwrapped = this.unwrapped_initializer(node.initializer);
		if (this._expressions.shape.is_new_expression(unwrapped)) {
			if (this._expressions.shape.is_identifier(unwrapped.expression)) {
				return unwrapped.expression.text;
			}
		}
		if (this._expressions.shape.is_identifier(unwrapped)) {
			return this._instance_files.instance_class(unwrapped.text, node);
		}
		return "";
	}

	/** Responsibilities: _instance class resolver initialization_. **/
	public constructor(
		instance_files: TypeScriptInstanceFilesContract,
		ast_adapters: TypeScriptInstanceFileIdentityAdapters,
	) {
		this._instance_files = instance_files;
		this._expressions = ast_adapters.expressions;
		this._declarations = ast_adapters.declarations;
		this._type_nodes = ast_adapters.type_nodes;
	}

	/** Responsibilities: _assignment receiver class resolution_. **/
	public assignment_class_name(node: ts.BinaryExpression): string {
		const initializer = this.unwrapped_initializer(node.right);
		if (this._expressions.shape.is_new_expression(initializer)) {
			if (this._expressions.shape.is_identifier(initializer.expression)) {
				return initializer.expression.text;
			}
		}
		if (this._expressions.shape.is_identifier(initializer)) {
			return this._instance_files.instance_class(initializer.text, node);
		}
		return "";
	}

	/** Responsibilities: _instance class resolution_. **/
	public class_name(node: ts.Node): string {
		let class_name = "";
		if (this._declarations.members.is_variable_declaration(node)) {
			class_name = this.initializer_class_name(node);
		}
		if (class_name.length === 0) {
			class_name = this.typed_name(node);
		}
		if (this._expressions.shape.is_binary_expression(node)) {
			if (this._expressions.shape.is_identifier(node.left)) {
				const assignment_class_name = this.assignment_class_name(node);
				if (assignment_class_name.length > 0) {
					class_name = assignment_class_name;
				}
			}
		}
		return class_name;
	}
}
