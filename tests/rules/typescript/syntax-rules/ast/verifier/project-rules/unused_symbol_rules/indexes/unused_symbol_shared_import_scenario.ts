import type { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import { SourceReferenceIndex } from "src/core/source_reference_index";
import type { UnusedSymbolDefinition } from "src/core/unused_symbol_types";
import { UnusedSymbolAliasIndex } from "src/rules/typescript/syntax-rules/ast/verifier/project-rules/unused_symbol_rules/indexes/unused_symbol_alias_index";
import { UnusedSymbolReceiver } from "src/rules/typescript/syntax-rules/ast/verifier/project-rules/unused_symbol_rules/indexes/unused_symbol_receiver";
import { UnusedSymbolReferenceIndex } from "src/rules/typescript/syntax-rules/ast/verifier/project-rules/unused_symbol_rules/indexes/unused_symbol_reference_index";
import type { LintSourceRecordData } from "src/source_types";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { ImportedSourceScanner } from "tests/bridge/ts/core/unused_symbol_import_scanner_fixture";
import { UnusedSymbolReferenceScenario } from "tests/linting/orchestration/runtime/global-analysis/unused-symbol-reference-scenario";
import type { TypeScriptAstFileFixture } from "tests/model/type_script_ast_file_fixture";

/** Responsibilities: _shared import setup_, _reference index inputs_. **/
export class UnusedSymbolSharedImportScenario {
	private readonly _map_cache: SourceFileMapCache;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;
	private readonly _ast_file_fixture: TypeScriptAstFileFixture;

	/** Responsibilities: _shared import source preparation_. **/
	private indexed_consumer(source: LintSourceRecordData): LintSourceRecordData {
		return {
			...source,
			normalized_ast: {
				...source.normalized_ast,
				source: {
					...source.normalized_ast.source,
					python_imports: [
						{
							line: 1,
							kind: "from" as const,
							module: "dependency",
							names: [
								{ name: "TargetA", alias: "local_a" },
								{ name: "TargetB", alias: "local_b" },
							],
						},
					],
				},
				references: {
					...source.normalized_ast.references,
					reference_aliases: [
						{ name: "local_a", target: "TargetA" },
						{ name: "local_b", target: "TargetB" },
					],
					symbol_references: [
						{ name: "local_a", line: 0 },
						{ name: "local_b", line: 1 },
					],
				},
			},
		};
	}

	/** Responsibilities: _shared import scenario initialization_. **/
	public constructor(
		map_cache: SourceFileMapCache,
		ast_adapters: TypeScriptAstAdapterDependencies,
		ast_file_fixture: TypeScriptAstFileFixture,
	) {
		this._map_cache = map_cache;
		this._ast_adapters = ast_adapters;
		this._ast_file_fixture = ast_file_fixture;
	}

	/** Responsibilities: _shared import definition setup_. **/
	public definitions(): UnusedSymbolDefinition[] {
		return ["TargetA", "TargetB"].map((name) => ({
			file: "/project/dependency.py",
			line: 1,
			name,
			kind: "type" as const,
			owner: "module" as const,
			owner_kind: "module" as const,
			contract_names: [],
		}));
	}

	/** Responsibilities: _reference index initialization_. **/
	public index_for(scanner: ImportedSourceScanner): UnusedSymbolReferenceIndex {
		const reference_scenario = new UnusedSymbolReferenceScenario(this._map_cache);
		const consumer = this.indexed_consumer(reference_scenario.consumer_source());
		const dependency = {
			...consumer,
			absolute_path: "/project/dependency.py",
			relative_path: "dependency.py",
			normalized_ast: {
				...consumer.normalized_ast,
				source: {
					...consumer.normalized_ast.source,
					python_imports: [],
				},
				references: {
					...consumer.normalized_ast.references,
					reference_aliases: [],
					symbol_references: [],
				},
			},
		};
		const definitions = this.definitions();
		const expression_adapters = this._ast_adapters.expressions;
		const registry_constructor = this._ast_file_fixture.registry_factory();
		const node_dispatcher = new registry_constructor<LintSourceRecordData>();
		const index = new UnusedSymbolReferenceIndex({
			source: {
				scanner: scanner,
				available_files: new Set([consumer.absolute_path, dependency.absolute_path]),
				definitions_by_file: new Map([[dependency.absolute_path, definitions]]),
				import_cache: new Map<string, ReadonlySet<string>>(),
			},
			operations: {
				references: new SourceReferenceIndex<string>(),
				node_dispatcher: node_dispatcher,
				alias_index: new UnusedSymbolAliasIndex(),
				receiver: new UnusedSymbolReceiver(
					expression_adapters.shape,
					this._ast_adapters.declarations,
					this._ast_adapters.module_analysis.type_nodes,
				),
			},
			adapters: {
				expression_adapters: expression_adapters,
				declaration_adapters: this._ast_adapters.declarations,
				type_node_adapter: this._ast_adapters.module_analysis.type_nodes,
				module_binding_adapter: this._ast_adapters.module_analysis.module_bindings,
				expression_literal_adapter: expression_adapters.literals,
			},
		});
		index.add_source(consumer);
		index.add_source(dependency);
		return index;
	}
}
