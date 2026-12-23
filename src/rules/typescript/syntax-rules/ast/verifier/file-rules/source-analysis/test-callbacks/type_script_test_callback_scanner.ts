import {
	JEST_AFTER_ALL_NAME,
	JEST_AFTER_EACH_NAME,
	JEST_BEFORE_ALL_NAME,
	JEST_BEFORE_EACH_NAME,
	JEST_BEFORE_TESTS_NAME,
	JEST_DESCRIBE_NAME,
	JEST_MODIFIER_NAMES,
	JEST_TEST_NAMES,
} from "src/constants";
import { TypeScriptTestCallbackBinding } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/test-callbacks/type_script_test_callback_binding";
import { TypeScriptTestFrameworkNames } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/test-callbacks/type_script_test_framework_names";
import { TypeScriptStringLiteralAliasResolution } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/type_script_string_literal_alias_resolution";

import type {
	TestAndHookCallbacks,
	TestCallCallbackRequest,
	TestCallbackCollectionRequest,
	TestFrameworkNames,
} from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/types";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _Jest test callback scopes_, _local test helper scopes_. **/
export class TypeScriptTestCallbackScanner {
	private readonly _test_framework_names: TypeScriptTestFrameworkNames;
	private readonly _suite_framework_names: TypeScriptTestFrameworkNames;
	private readonly _hook_framework_names: TypeScriptTestFrameworkNames;
	private readonly _source_file: ts.SourceFile;
	private readonly _callback_binding: TypeScriptTestCallbackBinding;
	private readonly _string_alias_resolution: TypeScriptStringLiteralAliasResolution;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _Jest call names_. **/
	private call_name(expression: ts.Expression): string {
		return this._typescript.syntax.identifier(expression).visit(
			(identifier) => identifier.text,
			() =>
				this._typescript.expression_construction.call_expression(expression).visit(
					(call) => this.call_name(call.expression),
					() =>
						this._typescript.expression_shape.property_access_expression(expression).visit(
							(property_access) => {
								const is_modifier = JEST_MODIFIER_NAMES.some((modifier) => modifier === property_access.name.text);
								if (is_modifier) {
									return this.call_name(property_access.expression);
								}
								return property_access.name.text;
							},
							() => "",
						),
				),
		);
	}

	/** Responsibilities: _Jest callback traversal_. **/
	private append_callbacks(request: TestCallbackCollectionRequest): void {
		const callback_appended = this._typescript.expression_construction.call_expression(request.node).visit(
			(call) => this.append_call_callback(this.call_callback_request(request, call)),
			() => false,
		);
		if (callback_appended) {
			return;
		}
		this._typescript.traversal.for_each_child(request.node, (child) => {
			this.append_callbacks({ ...request, node: child });
		});
	}

	/** Responsibilities: _Jest call callback routing_. **/
	private append_call_callback(call_context: TestCallCallbackRequest): boolean {
		const call = call_context.call;
		const name = this.call_name(call.expression);
		let routed = false;
		this._callback_binding.visit_call_callback(call, (callback) => {
			routed = this.append_suite_callback(call_context, callback, name);
			if (!routed) {
				routed = this.append_test_hook(call_context, callback, name);
			}
		});
		return routed;
	}

	/** Responsibilities: _test callback traversal context_. **/
	private call_callback_request(
		request: TestCallbackCollectionRequest,
		call: ts.CallExpression,
	): TestCallCallbackRequest {
		return {
			call,
			suites: request.suites,
			names: request.names,
			callbacks: request.callbacks,
		};
	}

	/** Responsibilities: _Jest suite callback routing_. **/
	private append_suite_callback(
		request: TestCallCallbackRequest,
		callback: ts.FunctionLikeDeclaration,
		framework_name: string,
	): boolean {
		if (!request.names.suite.has(framework_name) || callback.body === undefined) {
			return false;
		}
		this.append_callbacks({ ...request, node: callback.body, suites: [...request.suites, request.call] });
		return true;
	}

	/** Responsibilities: _test hook registration_. **/
	private append_test_hook(
		request: TestCallCallbackRequest,
		callback: ts.FunctionLikeDeclaration,
		framework_name: string,
	): boolean {
		if (request.names.test.has(framework_name)) {
			request.callbacks.tests.push({ call: request.call, callback, suites: request.suites });
			return true;
		}
		if (request.names.hook.has(framework_name)) {
			request.callbacks.hooks.push({ callback, suites: request.suites });
			return true;
		}
		return false;
	}

	/** Responsibilities: _source file binding_. **/
	public constructor(source_file: ts.SourceFile, typescript: TypeScriptModuleAdapterDependencies) {
		this._source_file = source_file;
		this._typescript = typescript;
		this._string_alias_resolution = new TypeScriptStringLiteralAliasResolution(source_file, this._typescript);
		this._callback_binding = new TypeScriptTestCallbackBinding(
			source_file,
			(expression, expression_site) =>
				this._string_alias_resolution.resolve_expression({
					expression,
					expression_site,
					visited: new Set<string>(),
				}),
			this._typescript,
		);
		this._test_framework_names = new TypeScriptTestFrameworkNames(source_file, JEST_TEST_NAMES, this._typescript);
		this._suite_framework_names = new TypeScriptTestFrameworkNames(source_file, [JEST_DESCRIBE_NAME], this._typescript);
		this._hook_framework_names = new TypeScriptTestFrameworkNames(
			source_file,
			[JEST_BEFORE_TESTS_NAME, JEST_BEFORE_ALL_NAME, JEST_BEFORE_EACH_NAME, JEST_AFTER_ALL_NAME, JEST_AFTER_EACH_NAME],
			this._typescript,
		);
	}

	/** Responsibilities: _Jest callback records_. **/
	public callbacks(): TestAndHookCallbacks {
		const callbacks: TestAndHookCallbacks = { tests: [], hooks: [] };
		const names = this.framework_names();
		this.append_callbacks({ node: this._source_file, suites: [], names, callbacks });
		return callbacks;
	}

	/** Responsibilities: _Jest framework call names_. **/
	public framework_names(): TestFrameworkNames {
		return {
			test: this._test_framework_names.names(),
			suite: this._suite_framework_names.names(),
			hook: this._hook_framework_names.names(),
		};
	}
}
