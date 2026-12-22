import type { ValueRulesContract } from "src/analysis_protocols";
import { ValueRules } from "src/linting/value_rules";
import type { ModuleBindingAdapterProtocol } from "src/project_protocols";
import type { BooleanExpressionContract } from "src/runtime_protocols";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstNamedDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type {
	TypeScriptAstExpressionLiteralAdapterProtocol,
	TypeScriptAstExpressionShapeAdapterProtocol,
	TypeScriptAstExpressionWrapperAdapterProtocol,
} from "src/type_script_ast_expression_adapter_protocols";
import type {
	TypeScriptAssignmentValuePredicatesContract,
	TypeScriptVariableDeclarationIndexContract,
} from "src/typescript_analysis_protocols";
import type { TypeScriptObjectAliasDeclarationIndexContract } from "src/typescript_runtime_protocols";
import ts from "typescript";

/** Responsibilities: _allowed assignment value classification_, _conditional assignment checks_. **/
export class TypeScriptAssignmentValuePredicates implements TypeScriptAssignmentValuePredicatesContract {
	private readonly _boolean_expression: BooleanExpressionContract;
	private readonly _value_rules: ValueRulesContract;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _expression_wrappers: TypeScriptAstExpressionWrapperAdapterProtocol;
	private readonly _expression_literals: TypeScriptAstExpressionLiteralAdapterProtocol;
	private readonly _module_bindings: ModuleBindingAdapterProtocol;
	private readonly _named_declarations: TypeScriptAstNamedDeclarationAdapterProtocol;

	private readonly _primitive_literal_kinds: Set<ts.SyntaxKind>;

	/** Responsibilities: _identification primitive literal assignment_. **/
	private primitive_literal(literal_expression: ts.Expression): boolean {
		if (this.is_literal_expression(literal_expression)) {
			return true;
		}
		return this._primitive_literal_kinds.has(literal_expression.kind);
	}

	/** Responsibilities: _identification simple default values_. **/
	private simple_default_value(default_value: ts.Expression): boolean {
		if (this.primitive_literal(default_value)) {
			return true;
		}
		if (this._expression_shape.is_array_literal(default_value)) {
			return default_value.elements.every(
				(element) => this._expression_wrappers.is_expression(element) && this.primitive_literal(element),
			);
		}
		if (this._expression_shape.is_object_literal(default_value)) {
			return default_value.properties.length === 0;
		}
		return false;
	}

	/** Responsibilities: _namespace dependency default classification_. **/
	private imported_namespace_default(namespace_expression: ts.Expression): boolean {
		if (!this._expression_shape.is_identifier(namespace_expression)) {
			return false;
		}
		return namespace_expression.getSourceFile().statements.some((statement) => {
			if (!this._module_bindings.is_import_declaration(statement)) {
				return false;
			}
			const import_clause = statement.importClause;
			if (import_clause === undefined) {
				return false;
			}
			const bindings = import_clause.namedBindings;
			if (bindings === undefined || !this._module_bindings.is_namespace_import(bindings)) {
				return false;
			}
			return bindings.name.text === namespace_expression.text;
		});
	}

	/** Responsibilities: _classification literal expressions usage_. **/
	private is_literal_expression(literal_candidate: ts.Expression): boolean {
		if (this._expression_literals.is_string_literal(literal_candidate)) {
			return true;
		}
		if (literal_candidate.kind === ts.SyntaxKind.NumericLiteral) {
			return true;
		}
		if (literal_candidate.kind === ts.SyntaxKind.BigIntLiteral) {
			return true;
		}
		const static_template = this._expression_literals.static_template({ node: literal_candidate });
		return static_template.map(
			() => true,
			() => false,
		);
	}

	/** Responsibilities: _classification both sides expression_. **/
	private boolean_operands(left: ts.Expression, right: ts.Expression, boolean_source: ts.SourceFile): boolean {
		if (!this._boolean_expression.boolean_expression(left, boolean_source)) {
			return false;
		}
		return this._boolean_expression.boolean_expression(right, boolean_source);
	}

	/** Responsibilities: _classification operand primitive expression_. **/
	private primitive_operand(
		primitive_value: ts.Expression,
		value_source: ts.SourceFile,
		value_rules: ValueRulesContract,
	): boolean {
		if (this.primitive_literal(primitive_value)) {
			return true;
		}
		return value_rules.typed_primitive(primitive_value, value_source);
	}

	/** Responsibilities: _enum member value classification_. **/
	private enum_member_value(declaration: ts.EnumDeclaration, member_name: string): boolean {
		return declaration.members.some((member) => {
			if (member.name.getText() !== member_name) {
				return false;
			}
			const initializer = member.initializer;
			if (initializer === undefined) {
				return false;
			}
			return this.primitive_expression(initializer);
		});
	}

	/** Responsibilities: _default value policy_. **/
	private allowed_default(allowed_value: ts.Expression): boolean {
		if (this.simple_default_value(allowed_value)) {
			return true;
		}
		return this.imported_namespace_default(allowed_value);
	}

	/** Responsibilities: _assignment predicate dependency initialization_. **/
	public constructor(
		boolean_expression: BooleanExpressionContract,
		variable_declaration_index: TypeScriptVariableDeclarationIndexContract,
		declaration_index: TypeScriptObjectAliasDeclarationIndexContract,
		expression_names: ExpressionNamesContract,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._primitive_literal_kinds = new Set([
			ts.SyntaxKind.NullKeyword,
			ts.SyntaxKind.TrueKeyword,
			ts.SyntaxKind.FalseKeyword,
		]);
		this._boolean_expression = boolean_expression;
		this._expression_shape = ast_adapters.expressions.shape;
		this._expression_wrappers = ast_adapters.expressions.wrappers;
		this._expression_literals = ast_adapters.expressions.literals;
		this._module_bindings = ast_adapters.module_analysis.module_bindings;
		this._named_declarations = ast_adapters.declarations.named;
		this._value_rules = new ValueRules(variable_declaration_index, declaration_index, expression_names, ast_adapters);
	}

	/** Responsibilities: _reporting assignment operand satisfies_. **/
	public operand_allowed(left: ts.Expression, right: ts.Expression, assignment_source: ts.SourceFile): boolean {
		if (this.boolean_operands(left, right, assignment_source)) {
			return true;
		}
		if (!this.primitive_operand(left, assignment_source, this._value_rules)) {
			return false;
		}
		return this.primitive_operand(right, assignment_source, this._value_rules);
	}

	/** Responsibilities: _reporting expression permitted primitive_. **/
	public primitive_expression(permitted_expression: ts.Expression): boolean {
		if (this._expression_wrappers.is_parenthesized_expression(permitted_expression)) {
			return this.allowed_default(permitted_expression.expression);
		}
		return this.allowed_default(permitted_expression);
	}

	/** Responsibilities: _enum member default classification_. **/
	public enum_member_default(enum_access: ts.Expression): boolean {
		if (!this._expression_shape.is_property_access(enum_access)) {
			return false;
		}
		if (!this._expression_shape.is_identifier(enum_access.expression)) {
			return false;
		}
		const enum_name = enum_access.expression.text;
		const member_name = enum_access.name.text;
		const enum_declarations = enum_access
			.getSourceFile()
			.statements.filter((statement) => this._named_declarations.is_enum_declaration(statement));
		return enum_declarations.some((declaration) => {
			if (declaration.name.text !== enum_name) {
				return false;
			}
			return this.enum_member_value(declaration, member_name);
		});
	}
}
