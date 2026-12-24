import { FoundCallbackValue } from "src/rules/typescript/syntax-rules/ast/verifier/found_callback_value";
import { FoundCallbackValue as MissingCallbackValue } from "src/rules/typescript/syntax-rules/ast/verifier/found_callback_value";
import type { CallbackValueStateContract } from "src/rules/typescript/syntax-rules/ast/verifier/type_script_test_callback_types";
import type { CallableInlineTypeParentCheck } from "src/rules/typescript/syntax-rules/types/types";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _inline type shape classification_, _inline generic argument analysis_. **/
export class InlineTypeShapeClassifier {
	private readonly _type_parents: readonly CallableInlineTypeParentCheck[];
	private readonly _signature_parents: readonly CallableInlineTypeParentCheck[];
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _inline type parent resolution_. **/
	private type_parent(type_node: ts.TypeNode): ts.Node {
		let parent = type_node.parent;
		while (true) {
			const outer_parent = this._typescript.type_syntax.parenthesized_type_node(parent).visit(
				(parenthesized) => parenthesized.parent,
				() => undefined,
			);
			if (outer_parent === undefined) {
				return parent;
			}
			parent = outer_parent;
		}
	}

	/** Responsibilities: _inline generic argument extraction_. **/
	private declared_type_arguments(type_owner: ts.Node): CallbackValueStateContract<readonly ts.TypeNode[]> {
		const type_reference = this._typescript.type_syntax.type_reference_node(type_owner).visit(
			(reference) => new FoundCallbackValue<readonly ts.TypeNode[]>(reference.typeArguments ?? []),
			() => new MissingCallbackValue<readonly ts.TypeNode[]>(),
		);
		return type_reference.visit(
			() =>
				this._typescript.syntax.expression_type_arguments(type_owner).visit(
					(expression) => new FoundCallbackValue<readonly ts.TypeNode[]>(expression.typeArguments ?? []),
					() => new MissingCallbackValue<readonly ts.TypeNode[]>(),
				),
			(arguments_list) => new FoundCallbackValue<readonly ts.TypeNode[]>(arguments_list),
		);
	}

	/** Responsibilities: _invocation type argument extraction_. **/
	private invocation_type_arguments(invocation: ts.Node): readonly ts.TypeNode[] {
		const call_type_arguments = this._typescript.expression_construction.call_expression(invocation).visit(
			(call) => call.typeArguments ?? [],
			() => undefined,
		);
		if (call_type_arguments !== undefined) {
			return call_type_arguments;
		}
		return this._typescript.expression_construction.new_expression(invocation).visit(
			(expression) => expression.typeArguments ?? [],
			() => [],
		);
	}

	/** Responsibilities: _inline generic argument extraction_. **/
	private generic_type_arguments(argument_owner: ts.Node): readonly ts.TypeNode[] {
		return this.declared_type_arguments(argument_owner).visit(
			() => this.invocation_type_arguments(argument_owner),
			(arguments_list) => arguments_list,
		);
	}

	/** Responsibilities: _generic type argument matching_. **/
	private matches_literal_argument(argument: ts.TypeNode, type_literal: ts.TypeLiteralNode): boolean {
		let current_argument = argument;
		while (true) {
			const unwrapped = this._typescript.type_syntax.parenthesized_type_node(current_argument).visit(
				(parenthesized) => parenthesized.type,
				() => undefined,
			);
			if (unwrapped === undefined) {
				return current_argument === type_literal;
			}
			current_argument = unwrapped;
		}
	}

	/** Responsibilities: _inline type classifier initialization_. **/
	public constructor(typescript: TypeScriptModuleAdapterDependencies) {
		this._typescript = typescript;
		this._type_parents = [
			(node) =>
				this._typescript.callable_declaration.parameter(node).visit(
					() => true,
					() => false,
				),
			(node) =>
				this._typescript.member_declaration.property_signature(node).visit(
					() => true,
					() => false,
				),
			(node) =>
				this._typescript.member_declaration.property_declaration(node).visit(
					() => true,
					() => false,
				),
			(node) =>
				this._typescript.callable_declaration.method_signature(node).visit(
					() => true,
					() => false,
				),
			(node) =>
				this._typescript.callable_declaration.function_declaration(node).visit(
					() => true,
					() => false,
				),
			(node) =>
				this._typescript.callable_declaration.method_declaration(node).visit(
					() => true,
					() => false,
				),
			(node) =>
				this._typescript.callable_declaration.function_type_node(node).visit(
					() => true,
					() => false,
				),
			(node) =>
				this._typescript.expression_construction.arrow_function(node).visit(
					() => true,
					() => false,
				),
			(node) =>
				this._typescript.callable_declaration.function_expression(node).visit(
					() => true,
					() => false,
				),
			(node) =>
				this._typescript.member_declaration.variable_declaration(node).visit(
					() => true,
					() => false,
				),
			(node) =>
				this._typescript.expression_shape.type_assertion_expression(node).visit(
					() => true,
					() => false,
				),
			(node) =>
				this._typescript.expression_construction.as_expression(node).visit(
					() => true,
					() => false,
				),
			(node) =>
				this._typescript.expression_construction.satisfies_expression(node).visit(
					() => true,
					() => false,
				),
		];
		this._signature_parents = [
			(node) =>
				this._typescript.callable_declaration.parameter(node).visit(
					() => true,
					() => false,
				),
			(node) =>
				this._typescript.member_declaration.property_signature(node).visit(
					() => true,
					() => false,
				),
			(node) =>
				this._typescript.member_declaration.property_declaration(node).visit(
					() => true,
					() => false,
				),
			(node) =>
				this._typescript.callable_declaration.function_declaration(node).visit(
					() => true,
					() => false,
				),
			(node) =>
				this._typescript.callable_declaration.method_declaration(node).visit(
					() => true,
					() => false,
				),
			(node) =>
				this._typescript.callable_declaration.method_signature(node).visit(
					() => true,
					() => false,
				),
			(node) =>
				this._typescript.expression_construction.arrow_function(node).visit(
					() => true,
					() => false,
				),
			(node) =>
				this._typescript.callable_declaration.function_expression(node).visit(
					() => true,
					() => false,
				),
		];
	}

	/** Responsibilities: _inline object classification_. **/
	public object_violation(candidate: ts.Node): boolean {
		const type_literal_result = this._typescript.type_syntax.type_literal_node(candidate).visit(
			(type_literal) => this._type_parents.some((check) => check(this.type_parent(type_literal))),
			() => undefined,
		);
		if (type_literal_result !== undefined) {
			return type_literal_result;
		}
		const class_expression = this._typescript.declaration_structure.class_expression(candidate).visit(
			() => true,
			() => undefined,
		);
		if (class_expression !== undefined) {
			return class_expression;
		}
		return this._typescript.callable_declaration.function_type_node(candidate).visit(
			(function_type) => this._signature_parents.some((check) => check(this.type_parent(function_type))),
			() => false,
		);
	}

	/** Responsibilities: _inline type member extraction_. **/
	public type_members(declaration: ts.Node): readonly ts.TypeElement[] {
		const interface_members = this._typescript.callable_declaration.interface_declaration(declaration).visit(
			(interface_declaration) => interface_declaration.members,
			() => undefined,
		);
		if (interface_members !== undefined) {
			return interface_members;
		}
		return this._typescript.member_declaration.type_alias_declaration(declaration).visit<readonly ts.TypeElement[]>(
			(type_alias) =>
				this._typescript.type_syntax.type_literal_node(type_alias.type).visit<readonly ts.TypeElement[]>(
					(type_literal) => type_literal.members,
					() => [],
				),
			() => [],
		);
	}

	/** Responsibilities: _inline generic classification_. **/
	public generic_type_node(type_literal: ts.TypeLiteralNode): boolean {
		const parent = this.type_parent(type_literal);
		return this.generic_type_arguments(parent).some((argument) => {
			return this.matches_literal_argument(argument, type_literal);
		});
	}

	/** Responsibilities: _inline union classification_. **/
	public inline_union(union_type: ts.UnionTypeNode): boolean {
		if (!this._signature_parents.some((check) => check(this.type_parent(union_type)))) {
			return false;
		}
		return union_type.types.every((member) =>
			this._typescript.type_syntax.literal_type_node(member).visit(
				() => true,
				() => false,
			),
		);
	}
}
