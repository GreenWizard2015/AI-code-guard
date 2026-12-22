import { FUNCTION_MODULE_NAMES, MAX_IMPORT_FAN_OUT, PYTHON_LANGUAGE } from "src/constants";
import type { FileViolationCollectorDependencies } from "src/linting/file_linting/types";
import { FileRemainingTextRules } from "src/linting/orchestration/runtime/file_linting/file_remaining_text_rules";
import { FileRemainingViolationCollector } from "src/linting/orchestration/runtime/file_linting/file_remaining_violation_collector";
import { ImportFanOut } from "src/linting/orchestration/runtime/global-rules/import_fan_out";
import { PythonReexports } from "src/linting/orchestration/runtime/python_reexports";
import { DiagnosticRule } from "src/model/diagnostic_rule";
import type { DirectoryFileViolationOptions, RemainingViolationOptions } from "src/model_types";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import { FunctionPlacementRules } from "src/rules/architecture/function_placement_rules";
import {
	MODULE_CONSTANT_FILES,
	MODULE_DECLARATION_FILES,
	MODULE_PROTOCOL_FILES,
	MODULE_TYPE_FILES,
} from "src/rules/constants";
import { DirectoryFileRules } from "src/rules/directory_file_rules";
import { ModuleDeclarationsRule } from "src/rules/support/module_declarations_rule";
import type { CodeCategoryIndexContract, DirectoryFileRulesContract } from "src/rules/support/protocols";
import { TypeScriptReexports } from "src/rules/type_script_reexports";
import type {
	CodingRuleLinterContract,
	FileDirectoryViolationOptions,
	FileViolationCollectorContract,
} from "src/shared_services_protocols";
import type { TestFileViolationCollectorContract } from "src/testing_protocols";
import type {
	TypeScriptAstAdapterDependencies,
	TypeScriptSourceFileAdapterProtocol,
} from "src/type_script_ast_compiler_operation_adapter_protocols";

/** Responsibilities: _file violation collection_, _directory rule assembly_, _test-file delegation_. **/
export class FileViolationCollector implements FileViolationCollectorContract {
	private readonly _import_fan_out: ImportFanOut;
	private readonly _function_placement_rules: FunctionPlacementRules;
	private readonly _remaining_text_rules: FileRemainingTextRules;
	private readonly _tests: TestFileViolationCollectorContract;
	private readonly _entry_point_files: ReadonlySet<string>;
	private readonly _path_adapter: NodePathAdapterProtocol;
	private readonly _code_categories: CodeCategoryIndexContract;
	private readonly _source_files: TypeScriptSourceFileAdapterProtocol;
	private readonly _typescript_ast_adapters: TypeScriptAstAdapterDependencies;

	/** Responsibilities: _directory file rules_. **/
	private directory_file_rules(): DirectoryFileRulesContract {
		return new DirectoryFileRules(
			this._path_adapter,
			new ModuleDeclarationsRule(
				MODULE_DECLARATION_FILES,
				MODULE_CONSTANT_FILES,
				MODULE_TYPE_FILES,
				MODULE_PROTOCOL_FILES,
				this._path_adapter,
			),
		);
	}

	/** Responsibilities: _Python directory rule input_. **/
	private rule_input(options: FileDirectoryViolationOptions): DirectoryFileViolationOptions {
		const { violations, source, file, text } = options;
		return {
			violations,
			file,
			text,
			classes: source.normalized_ast.source.classes,
			docstring_spans: source.normalized_ast.module_declarations.docstring_spans,
			normalized_ast: source.normalized_ast,
			unique_code_category: this._code_categories.category_is_unique(
				source.relative_path,
				source.normalized_ast,
				source.language,
				source.text,
			),
		};
	}

	/** Responsibilities: _remaining file violation initialization_. **/
	public constructor(dependencies: FileViolationCollectorDependencies) {
		const { tests, entry_point_files, code_categories, path_adapter, typescript_ast_adapters } = dependencies;
		this._tests = tests;
		this._entry_point_files = entry_point_files;
		this._path_adapter = path_adapter;
		this._code_categories = code_categories;
		this._source_files = dependencies.source_files;
		this._typescript_ast_adapters = typescript_ast_adapters;
		this._import_fan_out = new ImportFanOut(MAX_IMPORT_FAN_OUT, new DiagnosticRule("import-fan-out"));
		this._function_placement_rules = new FunctionPlacementRules(FUNCTION_MODULE_NAMES, path_adapter);
		this._remaining_text_rules = new FileRemainingTextRules(
			new PythonReexports(
				new TypeScriptReexports(
					new DiagnosticRule("reexports"),
					typescript_ast_adapters.declarations.named,
					typescript_ast_adapters.typescript,
				),
				/^[A-Za-z_]$/u,
				/^[A-Za-z0-9_]$/u,
			),
		);
	}

	/** Responsibilities: _directory diagnostics_, _test file diagnostics_. **/
	public append_directory(options: FileDirectoryViolationOptions): void {
		if (options.source.language !== PYTHON_LANGUAGE) {
			return;
		}
		this._tests.append_location(options.violations, options.source, options.file, options.stage_timer);
		this._tests.append(options.violations, options.source, options.file, options.project_root, options.stage_timer);
		const directory_rules = this.directory_file_rules();
		const rule_input = this.rule_input(options);
		directory_rules.append_file_violations(rule_input, options.stage_timer);
	}

	/** Responsibilities: _file-level remaining violation collection_. **/
	public append_remaining_violations(
		options: RemainingViolationOptions,
		coding_rule_linter: CodingRuleLinterContract,
	): void {
		const remaining = new FileRemainingViolationCollector(
			{
				options,
				dependencies: {
					import_fan_out: this._import_fan_out,
					function_placement_rules: this._function_placement_rules,
					text_rules: this._remaining_text_rules,
					coding_rule_linter,
					typescript_ast_adapters: this._typescript_ast_adapters,
				},
				entry_point: this._entry_point_files.has(options.file),
			},
			this._source_files,
		);
		remaining.append_common_rules();
		remaining.append_metric_rules();
		remaining.append_singletons();
	}
}
