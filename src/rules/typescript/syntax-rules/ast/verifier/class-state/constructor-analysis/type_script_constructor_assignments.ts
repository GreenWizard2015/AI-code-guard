import { TypeScriptConstructorParameters } from "src/rules/typescript/syntax-rules/ast/verifier/class-state/constructor-analysis/type_script_constructor_parameters";
import { TypeScriptAstTypeShape } from "src/rules/typescript/syntax-rules/ast/verifier/class-state/type_script_ast_type_shape";
import type {
	TypeScriptAstAdapterDependencies,
	TypeScriptModuleAdapterDependencies,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptClassFieldClassifierContract,
	TypeScriptClassFieldReadIndex,
	TypeScriptConstructorAssignmentsContract,
	TypeScriptConstructorParametersContract,
} from "src/typescript_analysis_protocols";
import ts from "typescript";

/** Responsibilities: _constructor dependencies_, _field invariants_. **/
export class TypeScriptConstructorAssignments implements TypeScriptConstructorAssignmentsContract {
	private readonly _constructor: ts.ConstructorDeclaration;
	private readonly _fields: TypeScriptClassFieldReadIndex;
	private readonly _classifier: TypeScriptClassFieldClassifierContract;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;
	private readonly _parameters: TypeScriptConstructorParametersContract;
	private readonly _names: ReadonlySet<string>;

	/** Responsibilities: _constructor assignment index_. **/
	private assignment_nodes(): ts.BinaryExpression[] {
		const body = this._constructor.body;
		const pending: ts.Node[] = [];
		if (body !== undefined) {
			pending.push(body);
		}
		const assignments: ts.BinaryExpression[] = [];
		while (pending.length > 0) {
			this.visit_next_node(pending, assignments);
		}
		return assignments;
	}

	/** Responsibilities: _constructor AST traversal step_. **/
	private visit_next_node(pending: ts.Node[], assignments: ts.BinaryExpression[]): void {
		const current = pending.pop();
		if (current === undefined) {
			return;
		}
		this._typescript.expression_construction.binary_expression(current).visit(
			(assignment) => assignments.push(assignment),
			() => undefined,
		);
		this._typescript.traversal.for_each_child(current, (child) => {
			pending.push(child);
		});
	}

	/** Responsibilities: _constructor field assignment recognition_. **/
	private assigned_field(node: ts.BinaryExpression): string {
		if (node.operatorToken.kind !== ts.SyntaxKind.EqualsToken) {
			return "";
		}
		return this._typescript.expression_shape.property_access_expression(node.left).visit(
			(left) => {
				if (left.expression.kind !== ts.SyntaxKind.ThisKeyword) {
					return "";
				}
				if (!this.constructor_value(node.right)) {
					return "";
				}
				return left.name.text;
			},
			() => "",
		);
	}

	/** Responsibilities: _constructor value recognition_. **/
	private constructor_value(expression: ts.Expression): boolean {
		if (this.source_is_parameter(expression)) {
			return true;
		}
		return this._typescript.expression_construction.new_expression(expression).visit(
				() => true,
				() =>
					this._typescript.expression_construction.call_expression(expression).visit(
						() => true,
						() =>
							this._typescript.expression_shape.object_literal_expression(expression).visit(
								() => true,
								() => false,
							),
					),
			);
	}

	/** Responsibilities: _parameter source recognition_. **/
	private source_is_parameter(expression: ts.Expression): boolean {
		let source = expression;
		let property_access = this._typescript.expression_shape.property_access_expression(source).visit(
			(access) => access,
			() => undefined,
		);
		while (property_access !== undefined) {
			source = property_access.expression;
			property_access = this._typescript.expression_shape.property_access_expression(source).visit(
				(access) => access,
				() => undefined,
			);
		}
		return this._typescript.syntax.identifier(source).visit(
			(identifier) => this._names.has(identifier.text),
			() => false,
		);
	}

	/** Responsibilities: _dependency assignment classification_. **/
	private is_dependency_assignment(node: ts.BinaryExpression, field: string): boolean {
		const classification = this._classifier.field(field);
		if (this._fields.used_fields.has(field) && !classification.data) {
			return true;
		}
		if (this._fields.used_fields.has(field)) {
			const uses_parameter = this._parameters.uses_parameter(node.right, this._names);
			if (uses_parameter && !classification.scalar) {
				return true;
			}
		}
		if (classification.is_public) {
			if (!classification.data) {
				return true;
			}
			return classification.collection;
		}
		return false;
	}

	/** Responsibilities: _scalar field classification_. **/
	private scalar_behavior(field: string): boolean {
		const classification = this._classifier.field(field);
		if (!classification.scalar) {
			return false;
		}
		if (this._fields.decision_fields.has(field)) {
			return true;
		}
		return this._fields.error_context_fields.has(field);
	}

	/** Responsibilities: _parameter property state_. **/
	private retains_parameter_state(parameter: ts.ParameterDeclaration, field_name: string): boolean {
		if (parameter.type === undefined) {
			return false;
		}
		const shape = new TypeScriptAstTypeShape(
			parameter.type,
			this._ast_adapters.module_analysis.type_nodes,
			this._ast_adapters.expressions.shape,
		);
		if (shape.scalar_type()) {
			return false;
		}
		if (this._fields.used_fields.has(field_name)) {
			return true;
		}
		return this._classifier.field(field_name).is_public;
	}

	/** Responsibilities: _parameter property retention_. **/
	private retains_parameter_property(): boolean {
		for (const parameter of this._constructor.parameters) {
			if (!this._parameters.property_modifier(parameter)) {
				continue;
			}
			const retains_parameter = this._typescript.syntax.identifier(parameter.name).visit(
				(name) => this.retains_parameter_state(parameter, name.text),
				() => false,
			);
			if (retains_parameter) {
				return true;
			}
		}
		return false;
	}

	/** Responsibilities: _constructor assignment initialization_. **/
	public constructor(
		constructor_node: ts.ConstructorDeclaration,
		fields: TypeScriptClassFieldReadIndex,
		classifier: TypeScriptClassFieldClassifierContract,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._constructor = constructor_node;
		this._fields = fields;
		this._classifier = classifier;
		this._ast_adapters = ast_adapters;
		this._typescript = ast_adapters.typescript;
		this._parameters = new TypeScriptConstructorParameters(constructor_node, ast_adapters);
		this._names = this._parameters.parameter_names();
	}

	/** Responsibilities: _constructor dependency retention_. **/
	public retains_dependency(): boolean {
		if (this.retains_parameter_property()) {
			return true;
		}
		for (const node of this.assignment_nodes()) {
			const field = this.assigned_field(node);
			if (field.length > 0 && this.is_dependency_assignment(node, field)) {
				return true;
			}
		}
		return false;
	}

	/** Responsibilities: _field invariant retention_. **/
	public retains_value_invariant(): boolean {
		for (const node of this.assignment_nodes()) {
			const field = this.assigned_field(node);
			if (field.length === 0 || !this._fields.used_fields.has(field)) {
				continue;
			}
			if (this.scalar_behavior(field)) {
				return true;
			}
		}
		return false;
	}
}
