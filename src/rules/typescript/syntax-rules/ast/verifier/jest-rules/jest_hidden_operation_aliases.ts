import {
	JEST_AFTER_ALL_NAME,
	JEST_AFTER_EACH_NAME,
	JEST_BEFORE_ALL_NAME,
	JEST_BEFORE_EACH_NAME,
	JEST_BEFORE_TESTS_NAME,
	JEST_DESCRIBE_NAME,
	JEST_MODIFIER_NAMES,
	JEST_TEAR_DOWN_NAME,
	JEST_TEST_NAMES,
} from "src/constants";
import { JestFrameworkApiMatcher } from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/jest_framework_api_matcher";
import { JestLocalOperationAliasIndex } from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/jest_local_operation_alias_index";
import { JestTestCallbackIndex } from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/jest_test_callback_index";
import type { JestTestCallbackIndexContract } from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/types";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstExpressionAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _Jest lifecycle aliases_, _framework API aliases_. **/
export class JestHiddenOperationAliases {
	private readonly _source_file: ts.SourceFile;
	private readonly _operation_names: Set<string>;
	private readonly _aliases: Set<string>;
	private readonly _namespaces: Set<string>;
	private readonly _known_namespaces: Set<string>;
	private readonly _framework_api_matcher: JestFrameworkApiMatcher;
	private readonly _test_names: Set<string>;
	private readonly _suite_names: Set<string>;
	private readonly _test_callback_index: JestTestCallbackIndexContract;
	private readonly _alias_index: JestLocalOperationAliasIndex;
	private readonly _adapters: TypeScriptAstExpressionAdapterDependencies;
	private readonly _adapter_dependencies: TypeScriptAstAdapterDependencies;

	/** Responsibilities: _wrapped lifecycle expression_. **/
	private unwrap_expression(expression: ts.Expression): ts.Expression {
		let candidate = expression;
		while (true) {
			if (this._adapters.wrappers.is_parenthesized_expression(candidate)) {
				candidate = candidate.expression;
				continue;
			}
			if (this._adapters.wrappers.is_as_expression(candidate)) {
				candidate = candidate.expression;
				continue;
			}
			if (this._adapters.wrappers.is_non_null(candidate)) {
				candidate = candidate.expression;
				continue;
			}
			return candidate;
		}
	}

	/** Responsibilities: _alias resolver state_. **/
	public constructor(source_file: ts.SourceFile, adapters: TypeScriptAstAdapterDependencies) {
		this._source_file = source_file;
		this._adapter_dependencies = adapters;
		this._adapters = adapters.expressions;
		this._operation_names = new Set([
			"before",
			"after",
			JEST_BEFORE_EACH_NAME,
			JEST_AFTER_EACH_NAME,
			JEST_BEFORE_ALL_NAME,
			JEST_AFTER_ALL_NAME,
			JEST_BEFORE_TESTS_NAME,
			"afterTests",
			"setup",
			"teardown",
			"setUp",
			JEST_TEAR_DOWN_NAME,
		]);
		this._aliases = new Set(this._operation_names);
		this._namespaces = new Set(["jest", "vi"]);
		this._known_namespaces = new Set(["jest", "vi", "test", "it"]);
		this._framework_api_matcher = new JestFrameworkApiMatcher(
			this._namespaces,
			this._known_namespaces,
			new Set(JEST_MODIFIER_NAMES),
			{
				expressions: {
					shape: this._adapter_dependencies.expressions.shape,
					literals: this._adapter_dependencies.expressions.literals,
				},
			},
		);
		this._test_names = new Set<string>(JEST_TEST_NAMES);
		this._suite_names = new Set([JEST_DESCRIBE_NAME]);
		this._test_callback_index = new JestTestCallbackIndex(
			this._source_file,
			this._framework_api_matcher,
			this._test_names,
			{
				declarations: { callables: this._adapter_dependencies.declarations.callables },
				expressions: { shape: this._adapter_dependencies.expressions.shape },
				traversal: this._adapter_dependencies.compiler.traversal,
			},
		);
		this._alias_index = new JestLocalOperationAliasIndex(
			{
				source_file: this._source_file,
				operation_names: this._operation_names,
				aliases: this._aliases,
				namespaces: this._namespaces,
				test_names: this._test_names,
				suite_names: this._suite_names,
				recognizer: this,
			},
			{
				declarations: { members: this._adapter_dependencies.declarations.members },
				expressions: {
					shape: this._adapter_dependencies.expressions.shape,
					literals: this._adapter_dependencies.expressions.literals,
				},
				module_bindings: this._adapter_dependencies.module_analysis.module_bindings,
				traversal: this._adapter_dependencies.compiler.traversal,
				identifier_factory: this._adapter_dependencies.compiler.factories,
			},
		);
	}

	/** Responsibilities: _framework alias inventory_, _test callback index initialization_. **/
	public initialize(): JestTestCallbackIndexContract {
		this._alias_index.collect_import_aliases();
		this._alias_index.collect_local_aliases();
		this._test_callback_index.collect();
		return this._test_callback_index;
	}

	/** Responsibilities: _hidden lifecycle recognition_. **/
	public recognizes_hidden_operation(expression: ts.Expression): boolean {
		const candidate = this.unwrap_expression(expression);
		if (this._adapters.shape.is_identifier(candidate)) {
			return this._aliases.has(candidate.text);
		}
		if (this._adapters.shape.is_property_access(candidate)) {
			if (candidate.name.text === "call" || candidate.name.text === "apply") {
				return this.recognizes_hidden_operation(candidate.expression);
			}
			return this._framework_api_matcher.matches_framework_api(candidate, this._operation_names);
		}
		if (this._adapters.shape.is_element_access(candidate)) {
			return this._framework_api_matcher.matches_framework_api(candidate, this._operation_names);
		}
		return false;
	}
}
