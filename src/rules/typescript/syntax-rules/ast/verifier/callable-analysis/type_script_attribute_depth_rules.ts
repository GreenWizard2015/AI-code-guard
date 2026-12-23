import { MetricViolations } from "src/analysis/metrics/metric_violations";
import type { ASTSourceRuleContract } from "src/ast_verifier_protocols";
import type { RuleContextContract } from "src/linting/types";
import type { ViolationContract } from "src/reporting_protocols";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { LineDepth } from "src/types";
import type { TypeScriptNodeVerificationRequest } from "src/typescript_analysis_types";
import type ts from "typescript";

/** Responsibilities: _property-chain depth_, _attribute-depth diagnostics_. **/
export class TypeScriptAttributeDepthRules implements ASTSourceRuleContract {
	private readonly _maximum_allowed_depth: number;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _nested property count_. **/
	private depth(node: ts.PropertyAccessExpression): number {
		let depth = 2;
		let expression = node.expression;
		let nested = true;
		while (nested) {
			nested = this._typescript.expression_shape.property_access_expression(expression).visit(
				(property) => {
					depth += 1;
					expression = property.expression;
					return true;
				},
				() => false,
			);
		}
		return depth;
	}

	/** Responsibilities: _attribute-depth diagnostic reporting_. **/
	private append_depth_violation(node: ts.PropertyAccessExpression, context: RuleContextContract, depth: number): void {
		const source_file = node.getSourceFile();
		const line = source_file.getLineAndCharacterOfPosition(node.getStart(source_file)).line;
		const violation: LineDepth = { line, depth };
		const violations: ViolationContract[] = [];
		const metrics = new MetricViolations(violations, context.state().source.file);
		metrics.append_depth_violations([violation]);
		for (const item of violations) {
			context.append_violation(item);
		}
	}

	/** Responsibilities: _attribute rule activation_. **/
	public constructor(typescript: TypeScriptModuleAdapterDependencies, maximum_allowed_depth = 4) {
		this._typescript = typescript;
		this._maximum_allowed_depth = maximum_allowed_depth;
	}

	/** Responsibilities: _attribute rule activation_. **/
	public active_for(source_code: string): boolean {
		return source_code.length > 0;
	}

	/** Responsibilities: _property access dispatch_. **/
	public verify(request: TypeScriptNodeVerificationRequest): void {
		this._typescript.expression_shape.property_access_expression(request.node).visit(
			(property) => {
				const parent_access = this._typescript.expression_shape.property_access_expression(property.parent).visit(
					() => true,
					() => false,
				);
				if (parent_access) {
					return;
				}
				const depth = this.depth(property);
				if (depth > this._maximum_allowed_depth) {
					this.append_depth_violation(property, request.context, depth);
				}
			},
			() => undefined,
		);
	}
}
