import { JEST_DESCRIBE_NAME } from "src/constants";
import { TypeScriptStaticExpressionOperations } from "src/parser/type_script_static_expression_operations";
import { TypeScriptStaticExpressionValues } from "src/parser/type_script_static_expression_values";
import type {
	JestNamespaceNameIndex,
	JestNamespaceNames,
} from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/types";
import type { StaticExpressionValuesContract } from "src/shared_services_protocols";
import type { TypeScriptExpressionAliasesContract } from "src/typescript_runtime_protocols";
import ts from "typescript";

/** Responsibilities: _Jest invocation names_, _namespace alias lookup_. **/
export class JestSuiteCallNames {
	private readonly _test_names: Set<string>;
	private readonly _modifier_names: Set<string>;
	private readonly _describe_name: string;
	private readonly _describe_aliases: TypeScriptExpressionAliasesContract;
	private readonly _test_aliases: TypeScriptExpressionAliasesContract;
	private readonly _it_aliases: TypeScriptExpressionAliasesContract;
	private readonly _static_expression_values: StaticExpressionValuesContract;
	private readonly _namespace_names: JestNamespaceNameIndex;
	private readonly _jest_globals_module: string;

	/** Responsibilities: _invocation expression unwrapping_. **/
	private unwrapped_expression(expression: ts.Expression): ts.Expression {
		let current = expression;
		while (true) {
			if (ts.isParenthesizedExpression(current)) {
				current = current.expression;
				continue;
			}
			if (ts.isAsExpression(current) || ts.isTypeAssertionExpression(current)) {
				current = current.expression;
				continue;
			}
			return current;
		}
	}

	/** Responsibilities: _namespace import extraction_. **/
	private namespace_import_name(statement: ts.Statement): string {
		if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier)) {
			return "";
		}
		if (statement.moduleSpecifier.text !== this._jest_globals_module) {
			return "";
		}
		const clause = statement.importClause;
		if (clause === undefined || clause.isTypeOnly || clause.namedBindings === undefined) {
			return "";
		}
		if (!ts.isNamespaceImport(clause.namedBindings)) {
			return "";
		}
		return clause.namedBindings.name.text;
	}

	/** Responsibilities: _namespace import collection_. **/
	private namespace_names(source_file: ts.SourceFile): ReadonlySet<string> {
		const cached = this._namespace_names.get(source_file);
		if (cached !== undefined) {
			return cached;
		}
		const names = new Set<string>();
		for (const statement of source_file.statements) {
			const name = this.namespace_import_name(statement);
			if (name.length > 0) {
				names.add(name);
			}
		}
		this._namespace_names.set(source_file, names);
		return names;
	}

	/** Responsibilities: _Jest namespace member lookup_. **/
	private imported_describe_member(namespace: ts.Expression, member_name: string, source_file: ts.SourceFile): boolean {
		if (member_name !== this._describe_name || !ts.isIdentifier(namespace)) {
			return false;
		}
		return this.namespace_names(source_file).has(namespace.text);
	}

	/** Responsibilities: _Jest element member lookup_. **/
	private element_describe_member(expression: ts.ElementAccessExpression): boolean {
		const argument = expression.argumentExpression;
		if (argument === undefined) {
			return false;
		}
		const is_string_literal = ts.isStringLiteral(argument);
		const is_static_template = ts.isNoSubstitutionTemplateLiteral(argument);
		if (!is_string_literal && !is_static_template) {
			return false;
		}
		return this.imported_describe_member(expression.expression, argument.text, expression.getSourceFile());
	}

	/** Responsibilities: _Jest namespace member lookup_. **/
	private namespace_describe_member(expression: ts.Expression): boolean {
		if (ts.isPropertyAccessExpression(expression)) {
			return this.imported_describe_member(expression.expression, expression.name.text, expression.getSourceFile());
		}
		if (ts.isElementAccessExpression(expression)) {
			return this.element_describe_member(expression);
		}
		return false;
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
		if (this.namespace_describe_member(expression)) {
			return this._describe_name;
		}
		return this.modifier_call_name(expression.expression, expression.name.text, property_context);
	}

	/** Responsibilities: _element invocation classification_. **/
	private expression_call_name(expression: ts.ElementAccessExpression, element_invocation_context: ts.Node): string {
		if (this.namespace_describe_member(expression)) {
			return this._describe_name;
		}
		return this.element_call_name(expression, element_invocation_context);
	}

	/** Responsibilities: _data driven test factory_. **/
	private each_factory(candidate_call: ts.CallExpression): boolean {
		const expression = this.unwrapped_expression(candidate_call.expression);
		if (!ts.isPropertyAccessExpression(expression)) {
			return false;
		}
		return expression.name.text === "each";
	}

	/** Responsibilities: _Jest invocation name state_. **/
	public constructor(
		describe_aliases: TypeScriptExpressionAliasesContract,
		test_aliases: TypeScriptExpressionAliasesContract,
		it_aliases: TypeScriptExpressionAliasesContract,
	) {
		this._describe_name = JEST_DESCRIBE_NAME;
		this._test_names = new Set(["test", "it"]);
		this._modifier_names = new Set(["only", "skip", "concurrent", "fails", "todo", "each"]);
		this._describe_aliases = describe_aliases;
		this._test_aliases = test_aliases;
		this._it_aliases = it_aliases;
		this._static_expression_values = new TypeScriptStaticExpressionValues(new TypeScriptStaticExpressionOperations());
		this._namespace_names = new WeakMap<ts.SourceFile, JestNamespaceNames>();
		this._jest_globals_module = "@jest/globals";
	}

	/** Responsibilities: _Jest invocation classification_. **/
	public call_name(candidate_expression: ts.Expression, invocation_context: ts.Node): string {
		const current = this.unwrapped_expression(candidate_expression);
		if (ts.isCallExpression(current)) {
			return this.call_name(current.expression, invocation_context);
		}
		if (ts.isIdentifier(current)) {
			return this.identifier_call_name(current, invocation_context);
		}
		if (ts.isPropertyAccessExpression(current)) {
			return this.property_call_name(current, invocation_context);
		}
		if (ts.isElementAccessExpression(current)) {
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
		if (!ts.isCallExpression(test_candidate.expression)) {
			return false;
		}
		return this.each_factory(test_candidate.expression);
	}
}
