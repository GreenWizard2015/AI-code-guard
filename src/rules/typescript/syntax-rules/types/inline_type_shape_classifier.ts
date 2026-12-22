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
			const outer_parent = this._typescript.syntax.parenthesized_type_node(parent).visit((parenthesized) => parenthesized.parent, () => undefined,);
			if (outer_parent === undefined) {
				return parent;
			}
			parent = outer_parent;
		}
	}

	/** Responsibilities: _inline generic argument extraction_. **/
	private generic_type_arguments(parent: ts.Node): readonly ts.TypeNode[] {
		const type_reference = this._typescript.syntax.type_reference_node(parent).visit((reference) => reference.typeArguments ?? [], () => undefined,);
		if (type_reference !== undefined) {
			return type_reference;
		}
		const expression_type_arguments = this._typescript.syntax.expression_type_arguments(parent).visit((expression) => expression.typeArguments ?? [], () => undefined,);
		if (expression_type_arguments !== undefined) {
			return expression_type_arguments;
		}
		const call_type_arguments = this._typescript.expression_construction.call_expression(parent).visit((call) => call.typeArguments ?? [], () => undefined,);
		if (call_type_arguments !== undefined) {
			return call_type_arguments;
		}
		return this._typescript.expression_construction.new_expression(parent).visit((expression) => expression.typeArguments ?? [], () => [],);
	}

	/** Responsibilities: _inline type classifier initialization_. **/
	public constructor(typescript: TypeScriptModuleAdapterDependencies) {
		this._typescript = typescript;
		this._type_parents = [
			(node) => this._typescript.callable_declaration.parameter(node).visit(() => true, () => false),
			(node) => this._typescript.member_declaration.property_signature(node).visit(() => true, () => false),
			(node) => this._typescript.member_declaration.property_declaration(node).visit(() => true, () => false),
			(node) => this._typescript.callable_declaration.method_signature(node).visit(() => true, () => false),
			(node) => this._typescript.callable_declaration.function_declaration(node).visit(() => true, () => false),
			(node) => this._typescript.callable_declaration.method_declaration(node).visit(() => true, () => false),
			(node) => this._typescript.callable_declaration.function_type_node(node).visit(() => true, () => false),
			(node) => this._typescript.expression_construction.arrow_function(node).visit(() => true, () => false),
			(node) => this._typescript.callable_declaration.function_expression(node).visit(() => true, () => false),
			(node) => this._typescript.member_declaration.variable_declaration(node).visit(() => true, () => false),
			(node) => this._typescript.expression_shape.type_assertion_expression(node).visit(() => true, () => false),
			(node) => this._typescript.expression_construction.as_expression(node).visit(() => true, () => false),
			(node) => this._typescript.expression_construction.satisfies_expression(node).visit(() => true, () => false),
		];
		this._signature_parents = [
			(node) => this._typescript.callable_declaration.parameter(node).visit(() => true, () => false),
			(node) => this._typescript.member_declaration.property_signature(node).visit(() => true, () => false),
			(node) => this._typescript.member_declaration.property_declaration(node).visit(() => true, () => false),
			(node) => this._typescript.callable_declaration.function_declaration(node).visit(() => true, () => false),
			(node) => this._typescript.callable_declaration.method_declaration(node).visit(() => true, () => false),
			(node) => this._typescript.callable_declaration.method_signature(node).visit(() => true, () => false),
			(node) => this._typescript.expression_construction.arrow_function(node).visit(() => true, () => false),
			(node) => this._typescript.callable_declaration.function_expression(node).visit(() => true, () => false),
		];
	}

	/** Responsibilities: _inline object classification_. **/
	public object_violation(candidate: ts.Node): boolean {
		const type_literal_result = this._typescript.syntax.type_literal_node(candidate).visit((type_literal) => this._type_parents.some((check) => check(this.type_parent(type_literal))), () => undefined,);
		if (type_literal_result !== undefined) {
			return type_literal_result;
		}
		const class_expression = this._typescript.declaration_structure.class_expression(candidate).visit(() => true, () => undefined,);
		if (class_expression !== undefined) {
			return class_expression;
		}
		return this._typescript.callable_declaration.function_type_node(candidate).visit((function_type) => this._signature_parents.some((check) => check(this.type_parent(function_type))), () => false,);
	}

	/** Responsibilities: _inline type member extraction_. **/
	public type_members(declaration: ts.Node): readonly ts.TypeElement[] {
		const interface_members = this._typescript.callable_declaration.interface_declaration(declaration).visit((interface_declaration) => interface_declaration.members, () => undefined,);
		if (interface_members !== undefined) {
			return interface_members;
		}
		return this._typescript.member_declaration.type_alias_declaration(declaration).visit<readonly ts.TypeElement[]>(
			(type_alias) =>
				this._typescript.syntax.type_literal_node(type_alias.type).visit<readonly ts.TypeElement[]>(
					(type_literal) => type_literal.members,
					() => [],
				),
			() => [],
		);
	}

	/** Responsibilities: _inline generic classification_. **/
	public generic_type_node(type_literal: ts.TypeLiteralNode): boolean {
		let parent = type_literal.parent;
		while (true) {
			const outer_parent = this._typescript.syntax.parenthesized_type_node(parent).visit((parenthesized) => parenthesized.parent, () => undefined,);
			if (outer_parent === undefined) {
				break;
			}
			parent = outer_parent;
		}
		return this.generic_type_arguments(parent).some((argument) => {
			let current_argument = argument;
			while (true) {
				const unwrapped = this._typescript.syntax.parenthesized_type_node(current_argument).visit(
					(parenthesized) => parenthesized.type,
					() => undefined,
				);
				if (unwrapped === undefined) {
					return current_argument === type_literal;
				}
				current_argument = unwrapped;
			}
		});
	}

	/** Responsibilities: _inline union classification_. **/
	public inline_union(union_type: ts.UnionTypeNode): boolean {
		if (!this._signature_parents.some((check) => check(this.type_parent(union_type)))) {
			return false;
		}
		return union_type.types.every((member) =>
			this._typescript.syntax.literal_type_node(member).visit(() => true, () => false),
		);
	}
}
