import type { TypeScriptAstMemberDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type { FieldWriteTargetContract } from "src/runtime_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type { TypeScriptAstExpressionWrapperAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type { TypeScriptAstLoopStatementAdapterProtocol } from "src/type_script_ast_statement_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _assignment target index_, _private field targets_, _class field mutation rules_. **/
export class TypeScriptFieldWriteTargetIndex implements FieldWriteTargetContract {
	private readonly _targets_by_expression: WeakMap<ts.Expression, readonly ts.PropertyAccessExpression[]>;
	private readonly _shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _wrappers: TypeScriptAstExpressionWrapperAdapterProtocol;
	private readonly _loops: TypeScriptAstLoopStatementAdapterProtocol;
	private readonly _members: TypeScriptAstMemberDeclarationAdapterProtocol;

	/** Responsibilities: _array assignment target indexing_. **/
	private array_targets(array_target: ts.ArrayLiteralExpression): ts.PropertyAccessExpression[] {
		return array_target.elements.flatMap((element) => {
			if (this._shape.is_spread_element(element)) {
				return this.targets(element.expression);
			}
			return this.targets(element);
		});
	}

	/** Responsibilities: _object literal target resolution_. **/
	private literal_targets(object_target: ts.ObjectLiteralExpression): ts.PropertyAccessExpression[] {
		return object_target.properties.flatMap((property) => {
			if (this._shape.is_property_assignment(property)) {
				return this.targets(property.initializer);
			}
			if (this._shape.is_spread_assignment(property)) {
				return this.targets(property.expression);
			}
			return [];
		});
	}

	/** Responsibilities: _for-in field mutation rules_. **/
	private for_in_violation(for_in_candidate: ts.Node): boolean {
		if (!this._loops.is_for_in(for_in_candidate)) {
			return false;
		}
		if (this._members.is_declaration_list(for_in_candidate.initializer)) {
			return false;
		}
		return this.invalid_field_target(for_in_candidate.initializer);
	}

	/** Responsibilities: _for-of field mutation rules_. **/
	private for_of_violation(for_of_candidate: ts.Node): boolean {
		if (!this._loops.is_for_of(for_of_candidate)) {
			return false;
		}
		if (this._members.is_declaration_list(for_of_candidate.initializer)) {
			return false;
		}
		return this.invalid_field_target(for_of_candidate.initializer);
	}

	/** Responsibilities: _loop field mutation rules_. **/
	private loop_write_violation(loop_candidate: ts.Node): boolean {
		if (this.for_in_violation(loop_candidate)) {
			return true;
		}
		return this.for_of_violation(loop_candidate);
	}

	/** Responsibilities: _assignment field mutation rules_. **/
	private assignment_write_violation(assignment_candidate: ts.Node): boolean {
		if (!this._shape.is_binary_expression(assignment_candidate)) {
			return false;
		}
		if (!this._shape.assignment_operator(assignment_candidate.operatorToken.kind)) {
			return false;
		}
		return this.invalid_field_target(assignment_candidate.left);
	}

	/** Responsibilities: _prefix update mutation rules_. **/
	private prefix_update_violation(prefix_candidate: ts.Node): boolean {
		if (!this._wrappers.is_prefix_unary(prefix_candidate)) {
			return false;
		}
		if (this._wrappers.increment_operator(prefix_candidate.operator)) {
			return this.invalid_field_target(prefix_candidate.operand);
		}
		if (this._wrappers.decrement_operator(prefix_candidate.operator)) {
			return this.invalid_field_target(prefix_candidate.operand);
		}
		return false;
	}

	/** Responsibilities: _postfix update mutation rules_. **/
	private postfix_update_violation(postfix_candidate: ts.Node): boolean {
		if (!this._wrappers.is_postfix_unary(postfix_candidate)) {
			return false;
		}
		if (this._wrappers.increment_operator(postfix_candidate.operator)) {
			return this.invalid_field_target(postfix_candidate.operand);
		}
		if (this._wrappers.decrement_operator(postfix_candidate.operator)) {
			return this.invalid_field_target(postfix_candidate.operand);
		}
		return false;
	}

	/** Responsibilities: _assignment target index setup_. **/
	public constructor(
		shape: TypeScriptAstExpressionShapeAdapterProtocol,
		wrappers: TypeScriptAstExpressionWrapperAdapterProtocol,
		loops: TypeScriptAstLoopStatementAdapterProtocol,
		members: TypeScriptAstMemberDeclarationAdapterProtocol,
	) {
		this._targets_by_expression = new WeakMap();
		this._shape = shape;
		this._wrappers = wrappers;
		this._loops = loops;
		this._members = members;
	}

	/** Responsibilities: _assignment expression target lookup_. **/
	public targets(target: ts.Expression): readonly ts.PropertyAccessExpression[] {
		const cached = this._targets_by_expression.get(target);
		if (cached !== undefined) {
			return cached;
		}
		let targets: ts.PropertyAccessExpression[] = [];
		if (this._shape.is_property_access(target)) {
			targets = [target];
		} else if (this._shape.is_array_literal(target)) {
			targets = this.array_targets(target);
		} else if (this._shape.is_object_literal(target)) {
			targets = this.literal_targets(target);
		}
		this._targets_by_expression.set(target, targets);
		return targets;
	}

	/** Responsibilities: _private field target policy_. **/
	public private_field_target(target: ts.PropertyAccessExpression): boolean {
		let current: ts.Expression = target;
		let root_field = "";
		while (this._shape.is_property_access(current)) {
			root_field = current.name.text;
			current = current.expression;
		}
		if (!this._shape.this_expression({ node: current })) {
			return false;
		}
		return root_field.startsWith("_");
	}

	/** Responsibilities: _field mutation target constraints_. **/
	public invalid_field_target(target: ts.Expression): boolean {
		return this.targets(target).some((candidate) => !this.private_field_target(candidate));
	}

	/** Responsibilities: _class field mutation constraints_. **/
	public field_write_violation(write_candidate: ts.Node): boolean {
		if (this.loop_write_violation(write_candidate)) {
			return true;
		}
		if (this.assignment_write_violation(write_candidate)) {
			return true;
		}
		if (this.prefix_update_violation(write_candidate)) {
			return true;
		}
		return this.postfix_update_violation(write_candidate);
	}
}
