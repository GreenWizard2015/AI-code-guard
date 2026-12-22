import type { TypeScriptCallableDeclarationAdapters } from "src/linting/test-support/types";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type { TypeScriptCompilerSemanticsAdapterProtocol } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { ExternalImportedTypesContract } from "src/shared_services_protocols";
import { SyntaxKind } from "typescript";
import type ts from "typescript";

/** Responsibilities: _object assignment analysis_, _contract assignment classification_. **/
export class FakeObjectAssignmentAnalysis {
	private readonly _external_contract_types: ExternalImportedTypesContract;
	private readonly _declarations: TypeScriptCallableDeclarationAdapters;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _compiler_semantics: TypeScriptCompilerSemanticsAdapterProtocol;

	/** Responsibilities: _external contract variable initializer_. **/
	private variable_initializer(declaration: ts.VariableDeclaration): boolean {
		if (declaration.initializer === undefined || declaration.type === undefined) {
			return false;
		}
		return this._external_contract_types.external_contract_type(
			declaration.initializer.getSourceFile(),
			declaration.type,
		);
	}

	/** Responsibilities: _external contract property initializer_. **/
	private property_initializer(property: ts.PropertyDeclaration): boolean {
		if (property.initializer === undefined || property.type === undefined) {
			return false;
		}
		return this._external_contract_types.external_contract_type(property.initializer.getSourceFile(), property.type);
	}

	/** Responsibilities: _contract property assignment lookup_. **/
	private assigned_property(owner: ts.ClassLikeDeclaration, assigned_name: string): boolean {
		for (const member of owner.members) {
			if (this.external_property(member, assigned_name)) {
				return true;
			}
		}
		return false;
	}

	/** Responsibilities: _external contract property matching_. **/
	private external_property(member: ts.ClassElement, assigned_name: string): boolean {
		if (!this._declarations.members.is_property_declaration(member)) {
			return false;
		}
		if (!this._expression_shape.is_identifier(member.name) || member.name.text !== assigned_name) {
			return false;
		}
		if (member.type === undefined) {
			return false;
		}
		return this._external_contract_types.external_contract_type(member.getSourceFile(), member.type);
	}

	/** Responsibilities: _class declaration owner lookup_. **/
	private class_owner(node: ts.Node): ts.Node {
		let owner = node;
		while (!this._declarations.callables.is_class_like(owner) && !this._declarations.named.is_source_file(owner)) {
			if (owner.parent === undefined) {
				return owner;
			}
			owner = owner.parent;
		}
		return owner;
	}

	/** Responsibilities: _this contract property assignment_. **/
	private this_assignment(assignment: ts.BinaryExpression): boolean {
		if (!this._expression_shape.is_property_access(assignment.left)) {
			return false;
		}
		const property = assignment.left;
		if (property.expression.kind !== SyntaxKind.ThisKeyword) {
			return false;
		}
		const owner = this.class_owner(assignment.parent);
		if (!this._declarations.callables.is_class_like(owner)) {
			return false;
		}
		return this.assigned_property(owner, property.name.text);
	}

	/** Responsibilities: _assignment analysis dependencies_. **/
	public constructor(
		external_contract_types: ExternalImportedTypesContract,
		declarations: TypeScriptCallableDeclarationAdapters,
		expression_shape: TypeScriptAstExpressionShapeAdapterProtocol,
		compiler_semantics: TypeScriptCompilerSemanticsAdapterProtocol,
	) {
		this._external_contract_types = external_contract_types;
		this._declarations = declarations;
		this._expression_shape = expression_shape;
		this._compiler_semantics = compiler_semantics;
	}

	/** Responsibilities: _external contract assignment lookup_. **/
	public external_contract_assignment(contract_object: ts.ObjectLiteralExpression): boolean {
		const parent = contract_object.parent;
		if (!this._expression_shape.is_binary_expression(parent) || parent.right !== contract_object) {
			return false;
		}
		if (!this._compiler_semantics.simple_assignment_operator(parent.operatorToken)) {
			return false;
		}
		return this.this_assignment(parent);
	}

	/** Responsibilities: _contract initializer classification_. **/
	public external_initializer(parent: ts.Node): boolean {
		if (this._declarations.members.is_variable_declaration(parent)) {
			return this.variable_initializer(parent);
		}
		if (this._declarations.members.is_property_declaration(parent)) {
			return this.property_initializer(parent);
		}
		return false;
	}

	/** Responsibilities: _constructor argument classification_. **/
	public constructor_argument(argument: ts.ObjectLiteralExpression, parent: ts.Node): boolean {
		if (!this._expression_shape.is_new_expression(parent)) {
			return false;
		}
		const arguments_list = parent.arguments;
		if (arguments_list === undefined) {
			return false;
		}
		return arguments_list.includes(argument);
	}

}
