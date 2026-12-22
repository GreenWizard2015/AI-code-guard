import type { TypeScriptInstanceFilesContract } from "src/model/protocols";
import type { TypeScriptInstanceFileIdentityAdapters } from "src/parser/references/instance/instance-resolution/types";
import type { TypeScriptAstTypeNodeAdapterProtocol } from "src/project_protocols";
import type { TypeScriptAstMemberDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type {
	TypeScriptAstExpressionShapeAdapterProtocol,
	TypeScriptAstExpressionWrapperAdapterProtocol,
} from "src/type_script_ast_expression_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _file identity_, _declaration aliases_. **/
export class TypeScriptInstanceFileIdentity {
	private readonly _imported_binding_files: ReadonlyMap<string, string>;
	private readonly _instance_files: TypeScriptInstanceFilesContract;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _expression_wrappers: TypeScriptAstExpressionWrapperAdapterProtocol;
	private readonly _members: TypeScriptAstMemberDeclarationAdapterProtocol;
	private readonly _type_nodes: TypeScriptAstTypeNodeAdapterProtocol;

	/** Responsibilities: _imported instance file lookup_. **/
	private imported_file(name: string): string {
		const file = this._imported_binding_files.get(name);
		if (file === undefined) {
			return "";
		}
		return file;
	}

	/** Responsibilities: _transparent initializer normalization_. **/
	private next_initializer(wrapper_expression: ts.Expression): ts.Expression {
		if (this._expression_wrappers.is_parenthesized_expression(wrapper_expression)) {
			return wrapper_expression.expression;
		}
		if (this._expression_wrappers.is_as_expression(wrapper_expression)) {
			return wrapper_expression.expression;
		}
		if (this._expression_wrappers.is_satisfies_expression(wrapper_expression)) {
			return wrapper_expression.expression;
		}
		if (this._expression_wrappers.is_type_assertion(wrapper_expression)) {
			return wrapper_expression.expression;
		}
		return wrapper_expression;
	}

	/** Responsibilities: _transparent initializer unwrapping_. **/
	private unwrapped_initializer(initializer_expression: ts.Expression): ts.Expression {
		let current = initializer_expression;
		while (true) {
			const next = this.next_initializer(current);
			if (next === current) {
				return current;
			}
			current = next;
		}
	}

	/** Responsibilities: _constructor expression file resolution_. **/
	private expression_file(source_expression: ts.Expression): string {
		const initializer = this.unwrapped_initializer(source_expression);
		if (this._expression_shape.is_new_expression(initializer)) {
			if (!this._expression_shape.is_identifier(initializer.expression)) {
				return "";
			}
			return this.imported_file(initializer.expression.text);
		}
		if (this._expression_shape.is_call_expression(initializer)) {
			if (!this._expression_shape.is_identifier(initializer.expression)) {
				return "";
			}
			return this.imported_file(initializer.expression.text);
		}
		return "";
	}

	/** Responsibilities: _declaration initializer file resolution_. **/
	private declaration_file(initialized_declaration: ts.Node): string {
		let initializer: ts.Expression | undefined;
		if (this._members.is_variable_declaration(initialized_declaration)) {
			initializer = initialized_declaration.initializer;
		} else if (this._members.is_parameter(initialized_declaration)) {
			initializer = initialized_declaration.initializer;
		} else {
			return "";
		}
		if (initializer === undefined) {
			return "";
		}
		return this.expression_file(initializer);
	}

	/** Responsibilities: _type reference name resolution_. **/
	private type_name(typed_declaration: ts.Node): string {
		if (this._members.is_variable_declaration(typed_declaration)) {
			if (typed_declaration.type === undefined) {
				return "";
			}
			return this.type_reference_name(typed_declaration.type);
		}
		if (this._members.is_parameter(typed_declaration)) {
			if (typed_declaration.type === undefined) {
				return "";
			}
			return this.type_reference_name(typed_declaration.type);
		}
		return "";
	}

	/** Responsibilities: _type reference name_. **/
	private type_reference_name(type: ts.TypeNode): string {
		if (!this._type_nodes.is_type_reference(type)) {
			return "";
		}
		const type_name = type.typeName;
		if (!this._expression_shape.is_identifier(type_name)) {
			return "";
		}
		return type_name.text;
	}

	/** Responsibilities: _typed declaration file resolution_. **/
	private type_file(typed_declaration: ts.Node): string {
		const name = this.type_name(typed_declaration);
		if (name.length === 0) {
			return "";
		}
		return this.imported_file(name);
	}

	/** Responsibilities: _variable alias file resolution_. **/
	private alias_file(alias_declaration: ts.VariableDeclaration): string {
		if (alias_declaration.initializer === undefined) {
			return "";
		}
		const unwrapped = this.unwrapped_initializer(alias_declaration.initializer);
		if (!this._expression_shape.is_identifier(unwrapped)) {
			return "";
		}
		return this._instance_files.instance_file(unwrapped.text, alias_declaration);
	}

	/** Responsibilities: _instance file resolver initialization_. **/
	public constructor(
		imported_binding_files: ReadonlyMap<string, string>,
		instance_files: TypeScriptInstanceFilesContract,
		ast_adapters: TypeScriptInstanceFileIdentityAdapters,
	) {
		this._imported_binding_files = imported_binding_files;
		this._instance_files = instance_files;
		this._expression_shape = ast_adapters.expressions.shape;
		this._expression_wrappers = ast_adapters.expressions.wrappers;
		this._members = ast_adapters.declarations.members;
		this._type_nodes = ast_adapters.type_nodes;
	}

	/** Responsibilities: _assignment receiver file resolution_. **/
	public assignment_file(assignment: ts.BinaryExpression): string {
		const initializer = this.unwrapped_initializer(assignment.right);
		if (this._expression_shape.is_identifier(initializer)) {
			return this._instance_files.instance_file(initializer.text, assignment);
		}
		return this.expression_file(initializer);
	}

	/** Responsibilities: _instance file resolution_. **/
	public file(file_query: ts.Node): string {
		let file = this.declaration_file(file_query);
		if (file.length === 0) {
			file = this.type_file(file_query);
		}
		if (file.length === 0 && this._members.is_variable_declaration(file_query)) {
			file = this.alias_file(file_query);
		}
		const is_assignment = this._expression_shape.is_binary_expression(file_query);
		const is_identifier_assignment = is_assignment && this._expression_shape.is_identifier(file_query.left);
		if (file.length === 0 && is_identifier_assignment) {
			file = this.assignment_file(file_query);
		}
		return file;
	}
}
