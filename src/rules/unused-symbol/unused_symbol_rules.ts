import type { UnusedSymbolReferenceIndexContract } from "src/contracts/protocols/global_analysis_protocols";
import { SourceReferenceIndex } from "src/core/source_reference_index";
import type { UnusedSymbolKind } from "src/core/unused_symbol_types";
import type { UnusedSymbolDefinition } from "src/core/unused_symbol_types";
import type { UnusedSymbolDefinitionCollection } from "src/core/unused_symbol_types";
import type { TypeScriptAstNodeObserverRegistryConstructorContract } from "src/parser/analysis/protocols";
import type { ModuleBindingAdapterProtocol } from "src/project_protocols";
import type { TypeScriptAstTypeNodeAdapterProtocol } from "src/project_protocols";
import type { RuleContract } from "src/reporting_protocols";
import type { ViolationContract } from "src/reporting_protocols";
import { UnusedSymbolDefinitionCollector } from "src/rules/typescript/syntax-rules/ast/verifier/project-rules/unused_symbol_rules/definitions/unused_symbol_definition_collector";
import { UnusedSymbolAliasIndex } from "src/rules/typescript/syntax-rules/ast/verifier/project-rules/unused_symbol_rules/indexes/unused_symbol_alias_index";
import { UnusedSymbolReceiver } from "src/rules/typescript/syntax-rules/ast/verifier/project-rules/unused_symbol_rules/indexes/unused_symbol_receiver";
import { UnusedSymbolReferenceIndex } from "src/rules/typescript/syntax-rules/ast/verifier/project-rules/unused_symbol_rules/indexes/unused_symbol_reference_index";
import { UnusedSymbolDefinitionCollection as DefinitionCollectionIndex } from "src/rules/unused-symbol/unused_symbol_definition_collection";
import { UnusedSymbolDefinitionReporter } from "src/rules/unused-symbol/unused_symbol_definition_reporter";
import type { UnusedSymbolReferenceIndexOptions, UnusedSymbolRulesOptions } from "src/rules/unused_symbol_rule_types";
import type { TestPathSyntaxContract } from "src/shared_services_protocols";
import type { ProjectSourceScanContract } from "src/source_protocols";
import type { LintSourceRecordData } from "src/source_types";
import type { TypeScriptAstExpressionAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstDeclarationAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstExpressionLiteralAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import { TestPathKind } from "src/types";

/** Responsibilities: _unused project symbol indexing_, _unused declaration reporting_. **/
export class UnusedSymbolRules {
	private readonly _test_path_syntax: TestPathSyntaxContract;
	private readonly _rules: ReadonlyMap<UnusedSymbolKind, RuleContract>;
	private readonly _test_only_rule: RuleContract;
	private readonly _sources: readonly LintSourceRecordData[];
	private readonly _scanner: ProjectSourceScanContract;
	private readonly _available_files: Set<string>;
	private readonly _registry_constructor: TypeScriptAstNodeObserverRegistryConstructorContract;
	private readonly _expression_adapters: TypeScriptAstExpressionAdapterDependencies;
	private readonly _declaration_adapters: TypeScriptAstDeclarationAdapterDependencies;
	private readonly _module_binding_adapter: ModuleBindingAdapterProtocol;
	private readonly _expression_literal_adapter: TypeScriptAstExpressionLiteralAdapterProtocol;
	private readonly _type_node_adapter: TypeScriptAstTypeNodeAdapterProtocol;
	private readonly _definitions_by_source: WeakMap<LintSourceRecordData, readonly UnusedSymbolDefinition[]>;
	/** Responsibilities: _unused symbol violation collection_. **/
	private violations(
		definitions: readonly UnusedSymbolDefinition[],
		production_index: UnusedSymbolReferenceIndexContract,
		test_reference_index: UnusedSymbolReferenceIndexContract,
	): ViolationContract[] {
		const violations: ViolationContract[] = [];
		for (const definition of definitions) {
			const reporter = new UnusedSymbolDefinitionReporter({
				violations,
				definition,
				production_index,
				test_reference_index,
				rules: this._rules,
				test_only_rule: this._test_only_rule,
			});
			reporter.append();
		}
		return violations;
	}

	/** Responsibilities: _production symbol definition collection_. **/
	private production_definitions(): UnusedSymbolDefinitionCollection {
		const all: UnusedSymbolDefinition[] = [];
		const by_file = new Map<string, UnusedSymbolDefinition[]>();
		for (const source of this._sources) {
			if (!source.file_name.product()) {
				continue;
			}
			if (this._test_path_syntax.classify(source.relative_path).has(TestPathKind.TestFile)) {
				continue;
			}
			const source_definitions = this.definitions(source);
			by_file.set(source.absolute_path, source_definitions);
			all.push(...source_definitions);
		}
		return { all, by_file };
	}

	/** Responsibilities: _production source usage indexing_. **/
	private index_production_sources(index: UnusedSymbolReferenceIndexContract): void {
		for (const source of this._sources) {
			if (!source.file_name.product()) {
				continue;
			}
			if (this._test_path_syntax.classify(source.relative_path).has(TestPathKind.TestFile)) {
				continue;
			}
			index.add_source(source);
		}
	}

	/** Responsibilities: _unused symbol index dependencies_. **/
	private reference_index_options(
		definitions_by_file: ReadonlyMap<string, readonly UnusedSymbolDefinition[]>,
	): UnusedSymbolReferenceIndexOptions {
		return {
			source: {
				scanner: this._scanner,
				available_files: this._available_files,
				definitions_by_file,
				import_cache: new Map<string, ReadonlySet<string>>(),
			},
			operations: {
				references: new SourceReferenceIndex<string>(),
				node_dispatcher: new this._registry_constructor<LintSourceRecordData>(),
				alias_index: new UnusedSymbolAliasIndex(),
				receiver: new UnusedSymbolReceiver(
					this._expression_adapters.shape,
					this._declaration_adapters,
					this._type_node_adapter,
				),
			},
			adapters: {
				expression_adapters: this._expression_adapters,
				declaration_adapters: this._declaration_adapters,
				type_node_adapter: this._type_node_adapter,
				module_binding_adapter: this._module_binding_adapter,
				expression_literal_adapter: this._expression_literal_adapter,
			},
		};
	}

	/** Responsibilities: _source definition collection_. **/
	private collect_source_definitions(source: LintSourceRecordData): UnusedSymbolDefinition[] {
		const source_entry = this._scanner.project_source_entry();
		const project_path = source_entry.project_path(source.absolute_path);
		if (source_entry.classification(project_path).entry) {
			this._definitions_by_source.set(source, []);
			return [];
		}
		const definitions_index = new DefinitionCollectionIndex();
		const collector = new UnusedSymbolDefinitionCollector(
			source,
			definitions_index,
			this._type_node_adapter,
			this._declaration_adapters,
			this._expression_adapters,
		);
		const definitions = collector.definitions();
		this._definitions_by_source.set(source, definitions);
		return definitions;
	}

	/** Responsibilities: _production usage index construction_. **/
	private production_index(collected: UnusedSymbolDefinitionCollection): UnusedSymbolReferenceIndexContract {
		const production_index = new UnusedSymbolReferenceIndex(this.reference_index_options(collected.by_file));
		for (const definition of collected.all) {
			production_index.add_implementation(definition);
		}
		for (const [file, names] of this._scanner.external_symbol_usages()) {
			for (const name of names) {
				production_index.add_external_usage(file, name);
			}
		}
		this.index_production_sources(production_index);
		return production_index;
	}

	/** Responsibilities: _test usage index construction_. **/
	private test_index(collected: UnusedSymbolDefinitionCollection): UnusedSymbolReferenceIndexContract {
		const test_reference_index = new UnusedSymbolReferenceIndex(this.reference_index_options(collected.by_file));
		for (const definition of collected.all) {
			test_reference_index.add_implementation(definition);
		}
		for (const source of this._sources) {
			if (!this._test_path_syntax.classify(source.relative_path).has(TestPathKind.TestFile)) {
				continue;
			}
			test_reference_index.add_source(source);
		}
		return test_reference_index;
	}

	/** Responsibilities: _unused symbol policy dependencies_. **/
	public constructor(options: UnusedSymbolRulesOptions) {
		const { analysis, adapters } = options;
		this._definitions_by_source = new WeakMap();
		this._test_path_syntax = analysis.test_path_syntax;
		this._rules = analysis.rules;
		this._test_only_rule = analysis.test_only_rule;
		this._sources = analysis.sources;
		this._scanner = analysis.scanner;
		this._available_files = new Set(analysis.sources.map((source) => source.absolute_path));
		this._registry_constructor = analysis.registry_constructor;
		this._expression_adapters = adapters.expression_adapters;
		this._declaration_adapters = adapters.declaration_adapters;
		this._module_binding_adapter = adapters.module_binding_adapter;
		this._expression_literal_adapter = adapters.expression_literal_adapter;
		this._type_node_adapter = adapters.type_node_adapter;
	}

	/** Responsibilities: _source unused-symbol definition access_. **/
	public definitions(source: LintSourceRecordData): UnusedSymbolDefinition[] {
		const known_definitions = this._definitions_by_source.get(source);
		if (known_definitions !== undefined) {
			return [...known_definitions];
		}
		if (!source.file_name.product()) {
			this._definitions_by_source.set(source, []);
			return [];
		}
		if (this._test_path_syntax.classify(source.relative_path).has(TestPathKind.TestFile)) {
			this._definitions_by_source.set(source, []);
			return [];
		}
		return this.collect_source_definitions(source);
	}

	/** Responsibilities: _project-wide unused symbol reporting_. **/
	public collect(): ViolationContract[] {
		const collected = this.production_definitions();
		const production_index = this.production_index(collected);
		const test_reference_index = this.test_index(collected);
		return this.violations(collected.all, production_index, test_reference_index);
	}
}
