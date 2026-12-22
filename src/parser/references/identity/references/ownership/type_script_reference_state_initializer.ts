import { INITIALIZED_REFERENCE_STATE, INITIALIZING_REFERENCE_STATE } from "src/constants";
import type { TypeScriptInstanceAliasCollectorContract } from "src/model/protocols";
import { TypeScriptImportedInstanceAliases } from "src/parser/references/identity/calls/type_script_imported_instance_aliases";
import { TypeScriptInstanceAliasCollector } from "src/parser/references/identity/instances/type_script_instance_alias_collector";
import { TypeScriptReferenceImportState } from "src/parser/references/identity/references/ownership/type_script_reference_import_state";
import type { ModuleBindingAdapterProtocol } from "src/project_protocols";
import type { TypeScriptAstExpressionLiteralAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type {
	TypeScriptReferenceStateInitializationContext,
	TypeScriptReferenceStateInitializationContract,
} from "src/type_script_reference_protocols";
import type { CallableStageOperation } from "src/types";

/** Responsibilities: _lazy TypeScript reference setup_, _setup reentrancy protection_. **/
export class TypeScriptReferenceStateInitializer implements TypeScriptReferenceStateInitializationContract {
	private readonly _context: TypeScriptReferenceStateInitializationContext;
	private readonly _states: Set<string>;
	private readonly _instance_collector: TypeScriptInstanceAliasCollectorContract;
	private readonly _expression_literals: TypeScriptAstExpressionLiteralAdapterProtocol;
	private readonly _module_bindings: ModuleBindingAdapterProtocol;

	/** Responsibilities: _optional initialization measurement_. **/
	private measure<T>(name: string, operation: CallableStageOperation<T>): T {
		const { source, reference_settings } = this._context;
		const stage_timer = source.stage_timer;
		if (stage_timer === undefined) {
			return operation();
		}
		return stage_timer.measure(`${reference_settings.stage_name_prefix}.${name}`, operation);
	}

	/** Responsibilities: _import and alias indexing_. **/
	private initialize_imports(): void {
		const { source, state, reference_settings } = this._context;
		this.measure("imports", () => {
			if (!reference_settings.resolve_imports) {
				return;
			}
			const imports = new TypeScriptReferenceImportState({
				source_file: source.source_file,
				project_root: source.project_root,
				source_files: source.source_resolver,
				source_io: source.source_io,
				path_adapter: source.path_adapter,
				module_bindings: this._module_bindings,
				import_literals: this._expression_literals,
				ast_adapters: this._context.ast_adapters,
			});
			imports.append_function_files(state.function_identities);
			imports.append_local_aliases(state.aliases);
		});
	}

	/** Responsibilities: _imported instance indexing_. **/
	private initialize_imported_instances(): void {
		const { source, state, reference_settings } = this._context;
		this.measure("imported-instances", () => {
			if (!reference_settings.resolve_imports) {
				return;
			}
			const imported_aliases = new TypeScriptImportedInstanceAliases(
				source.project_root,
				source.source_resolver,
				source.source_io,
				source.path_adapter,
				this._context.ast_adapters,
			);
			for (const [name, owner] of imported_aliases.imported_instance_aliases(source.source_file)) {
				state.instances.add(name, owner);
			}
		});
	}

	/** Responsibilities: _reference-state preparation_. **/
	public constructor(context: TypeScriptReferenceStateInitializationContext) {
		this._context = context;
		this._expression_literals = context.ast_adapters.expressions.literals;
		this._module_bindings = context.ast_adapters.module_analysis.module_bindings;
		this._states = new Set<string>();
		const source = context.source;
		this._instance_collector = new TypeScriptInstanceAliasCollector({
			shared: {
				source_file: source.source_file,
				instances: context.state.instances,
				properties: context.state.property_state,
				resolvers: context.state.ownership,
				call_return_analysis: context.state.call_return_analysis,
				expression_shape: context.ast_adapters.expressions.shape,
				member_declarations: context.ast_adapters.declarations.members,
			},
			traversal: source.traversal,
			aliases: context.state.aliases,
			type_nodes: context.ast_adapters.module_analysis.type_nodes,
			node_dispatcher: context.state.node_dispatcher,
		});
	}

	/** Responsibilities: _lazy reference-state preparation_. **/
	public initialize(): void {
		const { source, state } = this._context;
		if (this._states.has(INITIALIZED_REFERENCE_STATE)) {
			return;
		}
		if (this._states.has(INITIALIZING_REFERENCE_STATE)) {
			return;
		}
		this._states.add(INITIALIZING_REFERENCE_STATE);
		this.initialize_imports();
		this.measure("properties", () => state.property_state.append_tree(source.source_file));
		this.measure("variables-and-parameters", () => this._instance_collector.collect_bindings());
		this.initialize_imported_instances();
		this._states.add(INITIALIZED_REFERENCE_STATE);
	}
}
