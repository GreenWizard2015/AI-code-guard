import {
	TEMPORAL_FIELD_READ_EFFECT,
	TEMPORAL_FIELD_READ_WRITE_EFFECT,
	TEMPORAL_FIELD_WRITE_EFFECT,
} from "src/constants";
import type { TemporalFieldAccess } from "src/contracts/types/type_script_rule_group_types";
import type { TemporalFieldEffect } from "src/model_types";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import ts from "typescript";

/** Responsibilities: _single field access_, _read-write effect classification_. **/
export class TemporalFieldAccessAnalysis {
	private readonly _node: ts.Node;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _binary field effect_. **/
	private binary_effect(parent: ts.Node): TemporalFieldEffect {
		return this._typescript.expression_construction.binary_expression(parent).visit(
			(binary) => {
				if (binary.left !== this._node) {
					return TEMPORAL_FIELD_READ_EFFECT;
				}
				const operator = binary.operatorToken.kind;
				if (operator < ts.SyntaxKind.FirstAssignment || operator > ts.SyntaxKind.LastAssignment) {
					return TEMPORAL_FIELD_READ_EFFECT;
				}
				if (operator === ts.SyntaxKind.EqualsToken) {
					return TEMPORAL_FIELD_WRITE_EFFECT;
				}
				return TEMPORAL_FIELD_READ_WRITE_EFFECT;
			},
			() => TEMPORAL_FIELD_READ_EFFECT,
		);
	}

	/** Responsibilities: _unary field effect_. **/
	private unary_expression_effect(operator: ts.SyntaxKind, operand: ts.Expression): TemporalFieldEffect {
		if (operand !== this._node) {
			return TEMPORAL_FIELD_READ_EFFECT;
		}
		if (operator !== ts.SyntaxKind.PlusPlusToken && operator !== ts.SyntaxKind.MinusMinusToken) {
			return TEMPORAL_FIELD_READ_EFFECT;
		}
		return TEMPORAL_FIELD_READ_WRITE_EFFECT;
	}

	/** Responsibilities: _unary parent effect_. **/
	private unary_effect(parent: ts.Node): TemporalFieldEffect {
		return this._typescript.syntax.prefix_unary_expression(parent).visit(
			(expression) => this.unary_expression_effect(expression.operator, expression.operand),
			() =>
				this._typescript.syntax.postfix_unary_expression(parent).visit(
					(expression) => this.unary_expression_effect(expression.operator, expression.operand),
					() => TEMPORAL_FIELD_READ_EFFECT,
				),
		);
	}

	/** Responsibilities: _field access initialization_. **/
	public constructor(node: ts.Node, typescript: TypeScriptModuleAdapterDependencies) {
		this._node = node;
		this._typescript = typescript;
	}

	/** Responsibilities: _field access effect_. **/
	public effect(): TemporalFieldEffect {
		return this._typescript.expression_construction.binary_expression(this._node.parent).visit(
			(parent) => this.binary_effect(parent),
			() => this.unary_effect(this._node.parent),
		);
	}

	/** Responsibilities: _this field access effect_. **/
	public access(): TemporalFieldAccess {
		return this._typescript.expression_shape.property_access_expression(this._node).visit(
			(property_access) => {
				if (property_access.expression.kind !== ts.SyntaxKind.ThisKeyword) {
					return { present: false, name: "", read: false, write: false };
				}
				const effect = this.effect();
				return { present: true, name: property_access.name.text, ...effect };
			},
			() => ({ present: false, name: "", read: false, write: false }),
		);
	}
}
