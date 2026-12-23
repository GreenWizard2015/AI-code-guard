import type { StaticExpressionArrayContract } from "src/analysis_protocols";
import type { StaticArraySourceAppenderContract } from "src/analysis_protocols";
import { TypeScriptExpressionAliases } from "src/parser/type_script_expression_aliases";
import { StaticExpressionArray } from "src/parser/typescript-aliases/callables/static-array/static_expression_array";
import { TypeScriptStaticArrayIndexValues } from "src/parser/typescript-aliases/callables/static-array/type_script_static_array_index_values";
import { TypeScriptStaticArrayStructure } from "src/parser/typescript-aliases/callables/static-array/type_script_static_array_structure";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type { TypeScriptAstExpressionAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import { TypeScriptMemberAliases } from "src/type_script_member_aliases";
import type {
	TypeScriptStaticArrayStructureContract,
	TypeScriptStaticArrayValuesContract,
} from "src/typescript_analysis_protocols";
import type { TypeScriptStaticArrayExpressionTarget } from "src/typescript_analysis_protocols";
import type { TypeScriptExpressionAliasesContract } from "src/typescript_runtime_protocols";
import type { TypeScriptObjectAliasDeclarationIndexContract } from "src/typescript_runtime_protocols";
import type { TypeScriptMemberAliasesContract } from "src/typescript_runtime_protocols";
import ts from "typescript";

/** Responsibilities: _array values_, _spread values_. **/
export class TypeScriptStaticArrayValues
	implements TypeScriptStaticArrayValuesContract, StaticArraySourceAppenderContract
{
	private readonly _expression_names: ExpressionNamesContract;
	private readonly _array_aliases: TypeScriptExpressionAliasesContract;
	private readonly _array_member_aliases: TypeScriptMemberAliasesContract;
	private readonly _array_sources: Map<string, StaticExpressionArrayContract>;
	private readonly _structural_values: TypeScriptStaticArrayStructureContract;
	private readonly _expression_adapters: TypeScriptAstExpressionAdapterDependencies;

	/** Responsibilities: _array source part resolution_. **/
	private array_part(element: ts.Expression): StaticExpressionArrayContract {
		if (!this._expression_adapters.shape.is_spread_element(element)) {
			return new StaticExpressionArray([element], []);
		}
		const spread = this._expression_names.unwrap_transparent_expression(element.expression);
		if (this._expression_adapters.shape.is_array_literal(spread)) {
			return this.sequence(spread);
		}
		if (this._expression_adapters.shape.is_identifier(spread)) {
			const array = this._array_sources.get(spread.text);
			if (array !== undefined) {
				return array;
			}
		}
		return new StaticExpressionArray([], []);
	}

	/** Responsibilities: _static array argument expansion_. **/
	private append_argument(target: ts.Expression[], argument: ts.Expression): boolean {
		if (!this._expression_adapters.shape.is_spread_element(argument)) {
			target.push(argument);
			return true;
		}
		return this.append(target, argument.expression);
	}

	/** Responsibilities: _argument sequence expansion_. **/
	private append_expanded_arguments(target: ts.Expression[], call_arguments: readonly ts.Expression[]): boolean {
		if (call_arguments.length === 0) {
			return false;
		}
		const values: ts.Expression[] = [];
		for (const argument of call_arguments) {
			if (!this.append_argument(values, argument)) {
				return false;
			}
		}
		target.push(...values);
		return true;
	}

	/** Responsibilities: _array method source values_. **/
	private append_call_values(destination: ts.Expression[], expression: ts.CallExpression): boolean {
		if (this._array_aliases.receiver({ expression: expression.expression, node: expression })) {
			return this.append_expanded_arguments(destination, expression.arguments);
		}
		if (this.matches_array_method(expression, "of")) {
			return this.append_expanded_arguments(destination, expression.arguments);
		}
		if (!this.matches_array_method(expression, "from")) {
			return false;
		}
		return this.append_from_sources({ values: destination }, expression.arguments);
	}

	/** Responsibilities: _Array.from source collection_. **/
	private append_from_sources(
		context: TypeScriptStaticArrayExpressionTarget,
		array_from_arguments: readonly ts.Expression[],
	): boolean {
		const { values: target } = context;
		const sources: ts.Expression[] = [];
		if (!this.append_expanded_arguments(sources, array_from_arguments)) {
			return false;
		}
		for (const source of sources) {
			const resolved: ts.Expression[] = [];
			if (!this.append(resolved, source)) {
				return false;
			}
			target.push(...resolved);
		}
		return true;
	}

	/** Responsibilities: _new Array argument expansion_. **/
	private append_new_values(context: TypeScriptStaticArrayExpressionTarget, expression: ts.NewExpression): boolean {
		const { values: target } = context;
		if (!this._array_aliases.receiver({ expression: expression.expression, node: expression })) {
			return false;
		}
		if (expression.arguments === undefined) {
			return false;
		}
		return this.append_expanded_arguments(target, expression.arguments);
	}

	/** Responsibilities: _Array method invocation classification_. **/
	private matches_array_method(expression: ts.CallExpression, name: string): boolean {
		if (expression.expression.kind === ts.SyntaxKind.Identifier) {
			return this._array_member_aliases.property({ expression: expression.expression, node: expression, name });
		}
		const member = expression.expression;
		const is_property_access = this._expression_adapters.shape.is_property_access(member);
		const is_element_access = this._expression_adapters.shape.is_element_access(member);
		if (!is_property_access && !is_element_access) {
			return false;
		}
		if (this._array_aliases.member_name({ expression: member }) !== name) {
			return false;
		}
		return this._array_aliases.receiver({ expression: member.expression, node: expression });
	}

	/** Responsibilities: _dynamic array source resolution_. **/
	private append_dynamic_source(destination: ts.Expression[], current: ts.Expression): boolean {
		if (this._expression_adapters.shape.is_call_expression(current)) {
			return this.append_call_values(destination, current);
		}
		if (this._expression_adapters.shape.is_new_expression(current)) {
			return this.append_new_values({ values: destination }, current);
		}
		if (!this._expression_adapters.shape.is_identifier(current)) {
			return false;
		}
		const source = this._array_sources.get(current.text);
		if (source === undefined) {
			return false;
		}
		source.append_to(destination);
		return true;
	}

	/** Responsibilities: _static array source dependencies_. **/
	public constructor(
		array_sources: Map<string, StaticExpressionArrayContract>,
		numeric_sources: Map<string, number>,
		expression_names: ExpressionNamesContract,
		declaration_index: TypeScriptObjectAliasDeclarationIndexContract,
		expression_adapters: TypeScriptAstExpressionAdapterDependencies,
	) {
		this._array_sources = array_sources;
		const index_values = new TypeScriptStaticArrayIndexValues(
			numeric_sources,
			declaration_index,
			expression_names,
			expression_adapters,
		);
		this._structural_values = new TypeScriptStaticArrayStructure(
			array_sources,
			index_values,
			this,
			expression_adapters,
		);
		this._array_aliases = new TypeScriptExpressionAliases(
			"Array",
			declaration_index,
			expression_names,
			expression_adapters,
		);
		this._array_member_aliases = new TypeScriptMemberAliases(
			"Array",
			() => "",
			declaration_index,
			expression_names,
			expression_adapters,
		);
		this._expression_names = expression_names;
		this._expression_adapters = expression_adapters;
	}

	/** Responsibilities: _array source values collection_. **/
	public append(expressions: ts.Expression[], source_expression: ts.Expression): boolean {
		const current = this._expression_names.unwrap_transparent_expression(source_expression);
		if (this._structural_values.append(expressions, current)) {
			return true;
		}
		return this.append_dynamic_source(expressions, current);
	}

	/** Responsibilities: _array value sequence_. **/
	public values(expression: ts.Expression): readonly ts.Expression[] {
		const values: ts.Expression[] = [];
		this.append(values, expression);
		return values;
	}

	/** Responsibilities: _array source sequence_. **/
	public sequence(expression: ts.Expression): StaticExpressionArrayContract {
		const current = this._expression_names.unwrap_transparent_expression(expression);
		if (this._expression_adapters.shape.is_array_literal(current)) {
			if (!current.elements.some((element) => element.kind === ts.SyntaxKind.SpreadElement)) {
				return new StaticExpressionArray(current.elements, []);
			}
			const parts = current.elements.map((element) => this.array_part(element));
			return new StaticExpressionArray([], parts);
		}
		if (this._expression_adapters.shape.is_identifier(current)) {
			const source = this._array_sources.get(current.text);
			if (source === undefined) {
				return new StaticExpressionArray([], []);
			}
			return source;
		}
		return this._structural_values.sequence(current);
	}
}
