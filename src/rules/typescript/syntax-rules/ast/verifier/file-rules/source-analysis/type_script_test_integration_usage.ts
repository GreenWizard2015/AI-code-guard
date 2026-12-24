import { TypeScriptIntegrationImportBindings } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/imported-helpers/integration-imports/type_script_integration_import_bindings";
import { TypeScriptIntegrationImportScanner } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/imported-helpers/integration-imports/type_script_integration_import_scanner";
import { ImportedHelperModuleMarkerIndex } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/imported-helpers/process-analysis/imported_helper_module_marker_index";
import type {
	CallableImportedHelperBindingsLookup,
	CallableImportedHelperFileImportLookup,
} from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/imported-helpers/protocols";
import { TypeScriptImportedHelperImportIndex } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/imported-helpers/type_script_imported_helper_import_index";
import { TypeScriptImportedHelperIntegrationScanner } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/imported-helpers/type_script_imported_helper_integration_scanner";
import { TypeScriptStringLiteralAliasResolution } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/type_script_string_literal_alias_resolution";
import { TypeScriptTestHelperScanner } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/type_script_test_helper_scanner";
import type {
	HookCallback,
	TestAndHookCallbacks,
	TestCallback,
	TestIntegrationContext,
	TypeScriptTestIntegrationUsageOptions,
	TypeScriptTestIntegrationUse,
} from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/types";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _test integration attribution_, _file integration classification_. **/
export class TypeScriptTestIntegrationUsage {
	private readonly _source_file: ts.SourceFile;
	private readonly _callbacks: TestAndHookCallbacks;
	private readonly _string_alias_resolution: TypeScriptStringLiteralAliasResolution;
	private readonly _helper_scanner: TypeScriptTestHelperScanner;
	private readonly _import_scanner: TypeScriptIntegrationImportScanner;
	private readonly _binding_collector: TypeScriptIntegrationImportBindings;
	private readonly _helper_file_imported: CallableImportedHelperFileImportLookup;
	private readonly _helper_bindings: CallableImportedHelperBindingsLookup;
	private readonly _imported_helper_scanner: TypeScriptImportedHelperIntegrationScanner;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;

	/** Responsibilities: _test callback scope selection_. **/
	private test_callback_scopes(test: TestCallback, hooks: readonly HookCallback[]): ts.Node[] {
		const callback_scopes: ts.Node[] = [];
		if (test.callback.body !== undefined) {
			callback_scopes.push(test.callback.body);
		}
		for (const hook of hooks) {
			const applies_to_test = hook.suites.every((suite) => test.suites.includes(suite));
			if (!applies_to_test || hook.callback.body === undefined) {
				continue;
			}
			callback_scopes.push(hook.callback.body);
		}
		return callback_scopes;
	}

	/** Responsibilities: _test integration classification_. **/
	private test_uses_integration(callbacks: readonly ts.Node[], context: TestIntegrationContext): boolean {
		if (context.module_imports.length > 0 || context.module_call_use) {
			return true;
		}
		return this._import_scanner.integration_import_present(callbacks, context.bindings.names, this._ast_adapters);
	}

	/** Responsibilities: _individual test integration classification_. **/
	private test_case_use(
		test: TestCallback,
		hooks: readonly HookCallback[],
		context: TestIntegrationContext,
	): TypeScriptTestIntegrationUse {
		const callback_scopes = this.test_callback_scopes(test, hooks);
		const scopes = this._helper_scanner.scopes(callback_scopes);
		const line = this._source_file.getLineAndCharacterOfPosition(test.call.getStart(this._source_file)).line + 1;
		let has_integration_import = this.test_uses_integration(scopes, context);
		if (!has_integration_import && this._imported_helper_scanner.required_helper_names().size > 0) {
			has_integration_import = this._imported_helper_scanner.uses_process_helper(scopes);
		}
		return {
			line,
			has_integration_import,
		};
	}

	/** Responsibilities: _integration test usage initialization_. **/
	public constructor(options: TypeScriptTestIntegrationUsageOptions) {
		const { source_file, path_syntax, source_path, project_sources, callbacks, ast_adapters } = options;
		this._source_file = source_file;
		this._callbacks = callbacks;
		this._ast_adapters = ast_adapters;
		this._string_alias_resolution = new TypeScriptStringLiteralAliasResolution(source_file, ast_adapters.typescript);
		this._helper_scanner = new TypeScriptTestHelperScanner(
			source_file,
			(expression, expression_site) =>
				this._string_alias_resolution.resolve_expression({
					expression,
					expression_site,
					visited: new Set<string>(),
				}),
			this._ast_adapters,
		);
		this._import_scanner = new TypeScriptIntegrationImportScanner(source_file, path_syntax, ast_adapters);
		this._binding_collector = new TypeScriptIntegrationImportBindings(source_file, path_syntax, ast_adapters);
		const helper_import_index = new TypeScriptImportedHelperImportIndex(
			source_file,
			source_path,
			project_sources,
			path_syntax,
			ast_adapters,
		);
		const helper_module_markers = new ImportedHelperModuleMarkerIndex(
			source_file,
			source_path,
			project_sources,
			path_syntax,
			ast_adapters,
		);
		this._helper_file_imported = () => helper_module_markers.file_imported();
		this._helper_bindings = () => helper_import_index.bindings();
		this._imported_helper_scanner = new TypeScriptImportedHelperIntegrationScanner(
			helper_import_index.required_helper_sources(),
			ast_adapters,
		);
	}

	/** Responsibilities: _file integration import classification_. **/
	public file_imported(): boolean {
		const imports = this._import_scanner.runtime_imports();
		imports.push(...this._binding_collector.side_effect_imports());
		if (this._import_scanner.file_imported(imports)) {
			return true;
		}
		return this._helper_file_imported();
	}

	/** Responsibilities: _individual test integration attribution_. **/
	public cases(): TypeScriptTestIntegrationUse[] {
		const { tests, hooks } = this._callbacks;
		if (tests.length === 0) {
			return [];
		}
		const bindings = this._binding_collector.bindings();
		for (const [name, marker] of this._helper_bindings().names) {
			bindings.names.set(name, marker);
		}
		const context: TestIntegrationContext = {
			bindings,
			module_imports: this._import_scanner.module_imports(),
			module_call_use: this._import_scanner.module_calls_binding(bindings.names),
		};
		return tests.map((test) => this.test_case_use(test, hooks, context));
	}
}
