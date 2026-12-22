import { PUBLIC_FIELD_KIND } from "src/constants";
import { SourceReferenceIndex } from "src/core/source_reference_index";
import type { UnusedFieldOwner, UnusedSymbolDefinition } from "src/core/unused_symbol_types";
import { UnusedSymbolAliasIndex } from "src/rules/typescript/syntax-rules/ast/verifier/project-rules/unused_symbol_rules/indexes/unused_symbol_alias_index";
import { UnusedSymbolPropertyUsageIndex } from "src/rules/typescript/syntax-rules/ast/verifier/project-rules/unused_symbol_rules/indexes/unused_symbol_property_usage_index";
import { UnusedSymbolReceiver } from "src/rules/typescript/syntax-rules/ast/verifier/project-rules/unused_symbol_rules/indexes/unused_symbol_receiver";
import { UnusedSymbolReferenceIndex } from "src/rules/typescript/syntax-rules/ast/verifier/project-rules/unused_symbol_rules/indexes/unused_symbol_reference_index";
import type {
	TypeScriptAstAdapterDependencies,
	TypeScriptAstExpressionAdapterDependencies,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { LintSourceRecordData } from "src/source_types";
import { UnusedSymbolReferenceScenario } from "tests/linting/orchestration/runtime/global-analysis/unused-symbol-reference-scenario";
import { TypeScriptAstFileFixture } from "tests/model/type_script_ast_file_fixture";

/** Responsibilities: _contract field usage_, _index scan observation_. **/
export class UnusedSymbolPropertyUsageScenario {
	private readonly _scenario: UnusedSymbolReferenceScenario;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;
	private readonly _ast_file_fixture: TypeScriptAstFileFixture;
	private readonly _contract_count: number;
	private readonly _expression_adapters: TypeScriptAstExpressionAdapterDependencies;
	private readonly _class_count: number;
	private _contract_owner_scans: number;

	/** Responsibilities: _reference usage index initialization_. **/
	private usage_index(): UnusedSymbolReferenceIndex {
		const registry_constructor = this._ast_file_fixture.registry_factory();
		const node_dispatcher = new registry_constructor<LintSourceRecordData>();
		const expression_adapters = this._ast_adapters.expressions;
		return new UnusedSymbolReferenceIndex({
			source: {
				scanner: this._scenario.imported_source_scanner(),
				available_files: new Set(),
				definitions_by_file: new Map(),
				import_cache: new Map<string, ReadonlySet<string>>(),
			},
			operations: {
				references: new SourceReferenceIndex<string>(),
				node_dispatcher,
				alias_index: new UnusedSymbolAliasIndex(),
				receiver: new UnusedSymbolReceiver(
					expression_adapters.shape,
					this._ast_adapters.declarations,
					this._ast_adapters.module_analysis.type_nodes,
				),
			},
			adapters: {
				expression_adapters,
				declaration_adapters: this._ast_adapters.declarations,
				type_node_adapter: this._ast_adapters.module_analysis.type_nodes,
				module_binding_adapter: this._ast_adapters.module_analysis.module_bindings,
				expression_literal_adapter: expression_adapters.literals,
			},
		});
	}

	/** Responsibilities: _contract field owner setup_. **/
	private contract_owners(): UnusedFieldOwner[] {
		return Array.from({ length: this._contract_count }, (_, index) => ({
			file: `/project/contract_${index}.ts`,
			owner: `Contract${index}`,
		}));
	}

	/** Responsibilities: _class field definitions_. **/
	private class_fields_for(count: number): UnusedSymbolDefinition[] {
		return Array.from({ length: count }, (_, index) => ({
			file: `/project/class_${index}.ts`,
			line: 1,
			name: "id",
			kind: PUBLIC_FIELD_KIND,
			owner: `Class${index}`,
			owner_kind: "class" as const,
			contract_names: [],
		}));
	}

	/** Responsibilities: _contract field scenario initialization_. **/
	public constructor(
		scenario: UnusedSymbolReferenceScenario,
		ast_adapters: TypeScriptAstAdapterDependencies,
		ast_file_fixture: TypeScriptAstFileFixture,
		class_count: number = 96,
		contract_count: number = 80,
	) {
		this._scenario = scenario;
		this._ast_adapters = ast_adapters;
		this._ast_file_fixture = ast_file_fixture;
		this._contract_count = contract_count;
		this._expression_adapters = ast_adapters.expressions;
		this._class_count = class_count;
		this._contract_owner_scans = 0;
	}

	/** Responsibilities: _property usage index initialization_. **/
	public property_index(): UnusedSymbolPropertyUsageIndex {
		const usage_index = this.usage_index();
		const registry_constructor = this._ast_file_fixture.registry_factory();
		const node_dispatcher = new registry_constructor<LintSourceRecordData>();
		return new UnusedSymbolPropertyUsageIndex(
			usage_index,
			{
				property_usage_owners: () => [],
				contract_fields: () => {
					this._contract_owner_scans += 1;
					return this.contract_owners();
				},
			},
			node_dispatcher,
			this._expression_adapters,
		);
	}

	/** Responsibilities: _class field scenario inputs_. **/
	public class_fields(): UnusedSymbolDefinition[] {
		return this.class_fields_for(this._class_count);
	}

	/** Responsibilities: _contract owner scan count_. **/
	public contract_owner_scans(): number {
		return this._contract_owner_scans;
	}
}
