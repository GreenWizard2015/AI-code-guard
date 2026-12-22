import type {
	CallableGlobalProcessExpressionAnalysis,
	GlobalProcessConditionalLiteralRequest,
	GlobalProcessExpressionRequest,
	GlobalProcessObjectLiteralRequest,
} from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/imported-helpers/process-analysis/type_script_global_process_argument_analysis_types";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";

/** Responsibilities: _object literal traversal_, _array and conditional traversal_. **/
export class GlobalProcessLiteralAnalysis {
	private readonly _analyze_expression: CallableGlobalProcessExpressionAnalysis;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _literal analysis initialization_. **/
	public constructor(
		analyze_expression: CallableGlobalProcessExpressionAnalysis,
		typescript: TypeScriptModuleAdapterDependencies,
	) {
		this._analyze_expression = analyze_expression;
		this._typescript = typescript;
	}

	/** Responsibilities: _object literal process value_. **/
	public resolve_object(request: GlobalProcessObjectLiteralRequest): boolean {
		const expression = request.expression;
		return expression.properties.some((property) =>
			this._typescript.expression_shape.property_assignment(property).visit(
				(assignment) => this._analyze_expression({ ...request, expression: assignment.initializer }),
				() =>
					this._typescript.expression_shape.shorthand_property_assignment(property).visit(
						(shorthand) => this._analyze_expression({ ...request, expression: shorthand.name }),
						() =>
							this._typescript.expression_shape.spread_assignment(property).visit(
								(spread) => this._analyze_expression({ ...request, expression: spread.expression }),
								() => false,
							),
					),
			),
		);
	}

/** Responsibilities: _conitional literal process values_. **/
	public resolve_conditional(request: GlobalProcessConditionalLiteralRequest): boolean {
		const expression = request.expression;
		const true_branch = this._analyze_expression({ ...request, expression: expression.whenTrue });
		if (true_branch) {
			return true;
		}
		return this._analyze_expression({ ...request, expression: expression.whenFalse });
	}

	/** Responsibilities: _literal process value selection_. **/
	public resolve(request: GlobalProcessExpressionRequest): boolean {
		const expression = request.expression;
		return this._typescript.expression_shape.object_literal_expression(expression).visit(
			(object_literal) => this.resolve_object({ ...request, expression: object_literal }),
			() =>
				this._typescript.expression_construction.array_literal_expression(expression).visit(
					(array_literal) =>
						array_literal.elements.some((element) => this._analyze_expression({ ...request, expression: element })),
					() =>
						this._typescript.expression_construction.conditional_expression(expression).visit(
							(conditional) => this.resolve_conditional({ ...request, expression: conditional }),
							() => false,
						),
					),
			);
	}
}
