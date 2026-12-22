import { JEST_DESCRIBE_NAME } from "src/constants";
import { JEST_GLOBALS_MODULE, JEST_MODIFIER_NAMES, JEST_TEST_NAMES } from "src/constants";
import { JestNamespaceDescribe } from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/jest_namespace_describe";
import type { StaticExpressionValuesContract } from "src/shared_services_protocols";
import type { TypeScriptExpressionAliasesContract } from "src/typescript_runtime_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptAstExpressionShapeAdapterProtocol,
	TypeScriptAstExpressionWrapperAdapterProtocol,
} from "src/type_script_ast_expression_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _Jest invocation names_, _namespace alias lookup_. **/
export class JestSuiteCallNames {
	private readonly _test_names: Set<string>;
	private readonly _modifier_names: Set<string>;
	private readonly _describe_name: string;
	private readonly _describe_aliases: TypeScriptExpressionAliasesContract;
	private readonly _test_aliases: TypeScriptExpressionAliasesContract;
	private readonly _it_aliases: TypeScriptExpressionAliasesContract;
	private readonly _static_expression_values: StaticExpressionValuesContract;
	private readonly _namespace_describe_imports: JestNamespaceDescribe;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _expression_wrappers: TypeScriptAstExpressionWrapperAdapterProtocol;

	/** Responsibilities: _invocation expression unwrapping_. **/
	private unwrapped_expression(expression: ts.Expression): ts.Expression {
		let current = expression;
		while (true) {
			if (this._expression_wrappers.is_parenthesized_expression(current)) {
				current = current.expression;
				continue;
			}
			if (this._expression_wrappers.is_as_expression(current)) {
				current = current.expression;
				continue;
			}
			if (this._expression_wrappers.is_type_assertion(current)) {
				current = current.expression;
				continue;
			}
			return current;
		}
	}

	/** Responsibilities: _Jest identifier name lookup_. **/
	private identifier_call_name(call_identifier: ts.Identifier, identifier_context: ts.Node): string {
		if (this._describe_aliases.receiver({ expression: call_identifier, node: identifier_context })) {
			return this._describe_name;
		}
		if (this._test_aliases.receiver({ expression: call_identifier, node: identifier_context })) {
			return "test";
		}
		if (this._it_aliases.receiver({ expression: call_identifier, node: identifier_context })) {
			return "it";
		}
		return call_identifier.text;
	}

	/** Responsibilities: _computed modifier name lookup_. **/
	private element_call_name(modifier_access: ts.ElementAccessExpression, computed_element_context: ts.Node): string {
		const argument = modifier_access.argumentExpression;
		if (argument === undefined) {
			return "";
		}
		const modifier = this._static_expression_values.value(argument, computed_element_context);
		return this.modifier_call_name(modifier_access.expression, modifier, computed_element_context);
	}

	/** Responsibilities: _modifier invocation lookup_. **/
	private modifier_call_name(modified_expression: ts.Expression, modifier: string, modifier_context: ts.Node): string {
		if (!this._modifier_names.has(modifier)) {
			return "";
		}
		return this.call_name(this.unwrapped_expression(modified_expression), modifier_context);
	}

	/** Responsibilities: _property invocation classification_. **/
	private property_call_name(expression: ts.PropertyAccessExpression, property_context: ts.Node): string {
		if (this._namespace_describe_imports.matches(expression)) {
			return this._describe_name;
		}
		return this.modifier_call_name(expression.expression, expression.name.text, property_context);
	}

	/** Responsibilities: _element invocation classification_. **/
	private expression_call_name(expression: ts.ElementAccessExpression, element_invocation_context: ts.Node): string {
		if (this._namespace_describe_imports.matches(expression)) {
			return this._describe_name;
		}
		return this.element_call_name(expression, element_invocation_context);
	}

	/** Responsibilities: _data driven test factory_. **/
	private each_factory(candidate_call: ts.CallExpression): boolean {
		const expression = this.unwrapped_expression(candidate_call.expression);
		if (!this._expression_shape.is_property_access(expression)) {
			return false;
		}
		return expression.name.text === "each";
	}

	/** Responsibilities: _Jest invocation name state_. **/
	public constructor(
		describe_aliases: TypeScriptExpressionAliasesContract,
		test_aliases: TypeScriptExpressionAliasesContract,
		it_aliases: TypeScriptExpressionAliasesContract,
		static_expression_values: StaticExpressionValuesContract,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._describe_name = JEST_DESCRIBE_NAME;
		this._test_names = new Set(JEST_TEST_NAMES);
		this._modifier_names = new Set(JEST_MODIFIER_NAMES);
		this._describe_aliases = describe_aliases;
		this._test_aliases = test_aliases;
		this._it_aliases = it_aliases;
		this._static_expression_values = static_expression_values;
		this._namespace_describe_imports = new JestNamespaceDescribe(
			JEST_DESCRIBE_NAME,
			JEST_GLOBALS_MODULE,
			ast_adapters,
		);
		this._expression_shape = ast_adapters.expressions.shape;
		this._expression_wrappers = ast_adapters.expressions.wrappers;
	}

	/** Responsibilities: _Jest invocation classification_. **/
	public call_name(candidate_expression: ts.Expression, invocation_context: ts.Node): string {
		const current = this.unwrapped_expression(candidate_expression);
		if (this._expression_shape.is_call_expression(current)) {
			return this.call_name(current.expression, invocation_context);
		}
		if (this._expression_shape.is_identifier(current)) {
			return this.identifier_call_name(current, invocation_context);
		}
		if (this._expression_shape.is_property_access(current)) {
			return this.property_call_name(current, invocation_context);
		}
		if (this._expression_shape.is_element_access(current)) {
			return this.expression_call_name(current, invocation_context);
		}
		return "";
	}

	/** Responsibilities: _Jest test invocation classification_. **/
	public test_call(test_candidate: ts.CallExpression, call_name: string): boolean {
		if (this.each_factory(test_candidate)) {
			return false;
		}
		if (call_name.length > 0 && this._test_names.has(call_name)) {
			return true;
		}
		if (!this._expression_shape.is_call_expression(test_candidate.expression)) {
			return false;
		}
		return this.each_factory(test_candidate.expression);
	}
}
