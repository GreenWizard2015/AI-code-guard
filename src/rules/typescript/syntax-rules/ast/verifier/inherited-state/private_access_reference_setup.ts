import type { PrivateAccessAnalysisOptions } from "src/contracts/types/type_script_rule_group_types";
import { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import type { SourceFileMapContract, SourceFileResolverContract } from "src/core/project-source/types";
import { InMemoryProjectSourceIO } from "src/io/in_memory_project_source_io";
import type { TypeScriptAstSourceOptions } from "src/model/types";
import { ConstructorExpressionRules } from "src/parser/analysis/constructor_expression_rules";
import { ConstructorRules } from "src/parser/analysis/constructor_rules";
import { DeclarationPredicates } from "src/parser/analysis/declaration_predicates";
import type { TypeScriptAstNodeObserverRegistryConstructorContract } from "src/parser/analysis/protocols";
import { TypeScriptInstanceBindings } from "src/parser/references/identity/instances/type_script_instance_bindings";
import { TypeScriptReferenceOwnership } from "src/parser/references/identity/references/type_script_reference_ownership";
import { TypeScriptInstanceBindingNames } from "src/parser/references/instance/instance-resolution/type_script_instance_binding_names";
import { TypeScriptCallReturnAnalysis } from "src/parser/type_script_call_return_analysis";
import type { TypeScriptReferenceOwnershipDeclarationOptions } from "src/type_script_reference_protocols";
import type { TypeScriptReferenceContextContract } from "src/typescript_runtime_protocols";
import type ts from "typescript";

/** Responsibilities: _private access configuration_, _reference context construction_. **/
export class PrivateAccessReferenceSetup {
	private readonly _options: PrivateAccessAnalysisOptions;
	private readonly _registry_constructor: TypeScriptAstNodeObserverRegistryConstructorContract;

	/** Responsibilities: _reference source configuration_. **/
	private source_options(source_resolver: SourceFileResolverContract): TypeScriptAstSourceOptions {
		return {
			source_file: this._options.source_file,
			traversal: this._options.traversal,
			project_root: this._options.path_adapter.dirname(this._options.source_file.fileName),
			path_adapter: this._options.path_adapter,
			stage_timer: this._options.stage_timer,
			source_resolver,
			source_io: new InMemoryProjectSourceIO(new Map<string, string>(), this._options.path_adapter),
		};
	}

	/** Responsibilities: _reference declaration configuration_. **/
	private declaration_options(): TypeScriptReferenceOwnershipDeclarationOptions {
		const expression_rules = new ConstructorExpressionRules(this._options.ast_adapters);
		return {
			declaration_predicates: new DeclarationPredicates(
				new ConstructorRules(this._options.ast_adapters, expression_rules),
				expression_rules,
				this._options.ast_adapters,
			),
			declaration_names: new TypeScriptInstanceBindingNames(this._options.ast_adapters),
			instance_bindings: new TypeScriptInstanceBindings(),
		};
	}

	/** Responsibilities: _analysis dependency assignment_. **/
	public constructor(
		options: PrivateAccessAnalysisOptions,
		registry_constructor: TypeScriptAstNodeObserverRegistryConstructorContract,
	) {
		this._options = options;
		this._registry_constructor = registry_constructor;
	}

	/** Responsibilities: _private reference context creation_. **/
	public reference_context(source_resolver: SourceFileResolverContract): TypeScriptReferenceContextContract {
		return new TypeScriptReferenceOwnership({
			source: this.source_options(source_resolver),
			ast_adapters: this._options.ast_adapters,
			traversal_adapter: this._options.traversal_adapter,
			reference_settings: {
				stage_name_prefix: "file-analysis.typescript.script-rule.private-member-access.reference-resolution",
				resolve_imports: false,
			},
			aliases: { call_return_analysis: new TypeScriptCallReturnAnalysis(this._options.ast_adapters) },
			dispatch: { ownership_node_dispatcher: new this._registry_constructor<void>() },
			declarations: this.declaration_options(),
		});
	}

	/** Responsibilities: _private source resolver creation_. **/
	public source_resolver(): SourceFileResolverContract {
		const source_files: SourceFileMapContract = new Map<string, ts.SourceFile>();
		const map_cache = new SourceFileMapCache();
		return map_cache.for_map(source_files);
	}
}
