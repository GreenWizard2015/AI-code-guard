import type { ASTSourceRuleContract } from "src/ast_verifier_protocols";
import type { TypeScriptProjectAnalysisContract } from "src/ast_verifier_protocols";
import { TEST_PATH_SUFFIXES } from "src/constants";
import { TYPESCRIPT_LANGUAGE } from "src/constants";
import { UNUSED_SYMBOL_KIND } from "src/core/constants";
import type { UnusedSymbolKind } from "src/core/unused_symbol_types";
import type { TypeScriptRuleScopeContract } from "src/linting/types";
import { DiagnosticRule } from "src/model/diagnostic_rule";
import type { TypeScriptAstNodeObserverRegistryConstructorContract } from "src/parser/analysis/protocols";
import type { ProjectSourceAnalysisOptionsContract } from "src/project_analysis_types";
import type { RuleContract, ViolationContract } from "src/reporting_protocols";
import { RuleParameters } from "src/rule_parameters";
import type {
	TypeScriptProjectSourceInventory,
	TypeScriptProjectUnusedSymbolAstAdapters,
	TypeScriptProjectUnusedSymbolRuleAdapters,
} from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/project/types";
import type { TypeScriptProjectRuleCacheContract } from "src/rules/typescript/syntax-rules/ast/verifier/project-rules/types";
import { UnusedSymbolRules } from "src/rules/unused-symbol/unused_symbol_rules";
import type { UnusedSymbolRulesOptions } from "src/rules/unused_symbol_rule_types";
import type { LintSourceRecordData } from "src/source_types";
import { TestPathSyntax } from "src/test_path_syntax";
import type { TypeScriptAstNamedDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import { RuleParameterName, TestPathKind } from "src/types";
import type { TypeScriptNodeVerificationRequest } from "src/typescript_analysis_types";

/** Responsibilities: _unused symbol analysis_, _source file analysis_. **/
export class TypeScriptProjectUnusedSymbols implements ASTSourceRuleContract, TypeScriptProjectAnalysisContract {
	private readonly _cache: TypeScriptProjectRuleCacheContract;
	private readonly _registry_constructor: TypeScriptAstNodeObserverRegistryConstructorContract;
	private readonly _ast_adapters: TypeScriptProjectUnusedSymbolAstAdapters;
	private readonly _named_declarations: TypeScriptAstNamedDeclarationAdapterProtocol;

	/** Responsibilities: _project source file inventory_. **/
	private source_inventory(
		scope: ProjectSourceAnalysisOptionsContract,
		sources: readonly LintSourceRecordData[],
	): TypeScriptProjectSourceInventory {
		const ignored_files = scope.ignored_files();
		const included_sources = sources.filter((source) => !ignored_files.has(source.absolute_path));
		const typescript_absolute_files = new Set(included_sources.map((source) => source.absolute_path));
		const scanned_files = scope
			.scanner()
			.files()
			.filter((file) => typescript_absolute_files.has(file));
		const scanner = scope.scanner();
		const relative_paths = new Map(included_sources.map((source) => [source.absolute_path, source.relative_path]));
		return {
			scanner,
			scanned_files,
			available_files: new Set(scanned_files),
			relative_paths,
		};
	}

	/** Responsibilities: _unresolved project imports_. **/
	private missing_import_violations(inventory: TypeScriptProjectSourceInventory): ViolationContract[] {
		const missing_import_rule = new DiagnosticRule("missing-import");
		return inventory.scanned_files.flatMap((importer) => {
			const file = inventory.relative_paths.get(importer);
			if (file === undefined) {
				return [];
			}
			const unresolved = inventory.scanner.imports(importer, inventory.available_files).unresolved_specifiers();
			return unresolved.map((specifier) =>
				missing_import_rule.parameterized_violation(
					file,
					0,
					new RuleParameters(new Map([[RuleParameterName.Specifier, specifier]])),
				),
			);
		});
	}

	/** Responsibilities: _unreachable project source files_. **/
	private unused_file_violations(inventory: TypeScriptProjectSourceInventory): ViolationContract[] {
		const reachable = inventory.scanner.reachable_files([...inventory.scanned_files]);
		const unused_file_rule = new DiagnosticRule("unused-file");
		const test_path_syntax = new TestPathSyntax(TEST_PATH_SUFFIXES);
		return inventory.scanned_files.flatMap((file) => {
			const path = inventory.relative_paths.get(file);
			if (path === undefined || test_path_syntax.classify(path).has(TestPathKind.TestFile) || reachable.has(file)) {
				return [];
			}
			return [unused_file_rule.violation(path, 0)];
		});
	}

	/** Responsibilities: _unused symbol rule identities_. **/
	private symbol_rules(): ReadonlyMap<UnusedSymbolKind, RuleContract> {
		return new Map<UnusedSymbolKind, RuleContract>([
			[UNUSED_SYMBOL_KIND.Class, new DiagnosticRule("unused-class")],
			[UNUSED_SYMBOL_KIND.Constant, new DiagnosticRule("unused-constant")],
			[UNUSED_SYMBOL_KIND.Type, new DiagnosticRule("unused-type")],
			[UNUSED_SYMBOL_KIND.PublicField, new DiagnosticRule("unused-public-field")],
			[UNUSED_SYMBOL_KIND.ModuleVariable, new DiagnosticRule("unused-module-variable")],
		]);
	}

	/** Responsibilities: _unused symbol analysis adapters_. **/
	private symbol_adapters(): TypeScriptProjectUnusedSymbolRuleAdapters {
		return {
			expression_adapters: this._ast_adapters.expressions,
			declaration_adapters: this._ast_adapters.declarations,
			module_binding_adapter: this._ast_adapters.module_bindings,
			expression_literal_adapter: this._ast_adapters.expressions.literals,
			type_node_adapter: this._ast_adapters.type_nodes,
		};
	}

	/** Responsibilities: _unused symbol rule configuration_. **/
	private symbol_options(rule_scope: TypeScriptRuleScopeContract): UnusedSymbolRulesOptions {
		const ignored_files = rule_scope.project_analysis().ignored_files();
		const sources = rule_scope
			.source_files(TYPESCRIPT_LANGUAGE)
			.filter((source) => !ignored_files.has(source.absolute_path));
		return {
			analysis: {
				test_path_syntax: new TestPathSyntax(TEST_PATH_SUFFIXES),
				rules: this.symbol_rules(),
				test_only_rule: new DiagnosticRule("test-only-usage"),
				sources,
				scanner: rule_scope.project_analysis().scanner(),
				registry_constructor: this._registry_constructor,
			},
			adapters: this.symbol_adapters(),
		};
	}

	/** Responsibilities: _unused symbol rule diagnostics_. **/
	private symbol_violations(options: UnusedSymbolRulesOptions): ViolationContract[] {
		const rules = new UnusedSymbolRules(options);
		const typescript_files = new Set(options.analysis.sources.map((source) => source.relative_path));
		return rules.collect().filter((violation) => typescript_files.has(violation.file()));
	}

	/** Responsibilities: _unused-symbol rule initialization_. **/
	public constructor(
		cache: TypeScriptProjectRuleCacheContract,
		registry_constructor: TypeScriptAstNodeObserverRegistryConstructorContract,
		ast_adapters: TypeScriptProjectUnusedSymbolAstAdapters,
	) {
		this._cache = cache;
		this._registry_constructor = registry_constructor;
		this._ast_adapters = ast_adapters;
		this._named_declarations = ast_adapters.declarations.named;
	}

	/** Responsibilities: _unused-symbol rule activation_. **/
	public active_for(): boolean {
		return true;
	}

	/** Responsibilities: _unused symbol reporting_. **/
	public verify(symbol_request: TypeScriptNodeVerificationRequest): void {
		if (this._named_declarations.is_source_file(symbol_request.node)) {
			this._cache.append_for_source(symbol_request, this);
		}
	}

	/** Responsibilities: _project unused-symbol violation collection_. **/
	public collect_project_violations(symbol_request: TypeScriptNodeVerificationRequest): ViolationContract[] {
		const rule_scope = symbol_request.context.state().project.rule_scope;
		if (!rule_scope.project_scope()) {
			return [];
		}
		const scope = rule_scope.project_analysis();
		const sources = rule_scope.source_files(TYPESCRIPT_LANGUAGE);
		const inventory = this.source_inventory(scope, sources);
		const symbol_violations = this.symbol_violations(this.symbol_options(rule_scope));
		const missing_import_violations = this.missing_import_violations(inventory);
		const unused_file_violations = this.unused_file_violations(inventory);
		return [...symbol_violations, ...missing_import_violations, ...unused_file_violations];
	}
}
