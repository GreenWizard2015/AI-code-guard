import { ASTVerifierRegistry } from "src/ast_verifier_registry";
import type { SourceFileResolverContract } from "src/core/project-source/types";
import { TypeScriptModuleExportsContext } from "src/focused/module-resolution/exports/type_script_module_exports_context";
import type {
	CodingRuleSourceResolverRequest,
	CodingRuleSourceServiceCacheEntry,
	CodingRuleSourceServices,
	CodingRuleSourceServicesCacheOptions,
} from "src/linting/coding_rule_source_services_types";
import { AstPropertySourceIndexCache } from "src/model/ast/ast_property_source_index_cache";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { TypeScriptAstNodeObserverRegistryConstructorContract } from "src/parser/analysis/protocols";
import { TypeScriptExpressionNames } from "src/parser/type_script_expression_names";
import { TypeScriptArrayStateRules } from "src/rules/typescript/syntax-rules/types/array_state/type_script_array_state_rules";
import type { AstPropertyBindingIndexContract, ProjectSourceIOContract } from "src/source_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";

/** Responsibilities: _resolver cache_, _analysis service storage_. **/
export class CodingRuleSourceServicesCache {
	private readonly _project_root: string;
	private readonly _filesystem_fallback: boolean;
	private readonly _source_io: ProjectSourceIOContract;
	private readonly _property_bindings: AstPropertyBindingIndexContract;
	private readonly _registry_constructor: TypeScriptAstNodeObserverRegistryConstructorContract;
	private readonly _typescript_ast_adapters: TypeScriptAstAdapterDependencies;
	private readonly _path_adapter: NodePathAdapterProtocol;
	private readonly _services_by_resolver: WeakMap<SourceFileResolverContract, CodingRuleSourceServices>;

	/** Responsibilities: _resolver service construction_. **/
	private create_services(request: CodingRuleSourceResolverRequest): CodingRuleSourceServices {
		const { resolver } = request;
		const exports_context = new TypeScriptModuleExportsContext({
			project_root: this._project_root,
			source_files: resolver,
			filesystem_fallback: this._filesystem_fallback,
			source_io: this._source_io,
			path_adapter: this._path_adapter,
			typescript: this._typescript_ast_adapters.typescript,
		});
		const node_rules = new ASTVerifierRegistry(
			new TypeScriptArrayStateRules(new TypeScriptExpressionNames(), this._typescript_ast_adapters),
			this._registry_constructor,
			this._typescript_ast_adapters,
			this._path_adapter,
		);
		node_rules.initialize();
		return {
			module_exports: exports_context.module_exports(),
			source_index: new AstPropertySourceIndexCache(
				this._property_bindings,
				this._typescript_ast_adapters.declarations.named,
			),
			node_rules,
		};
	}

	/** Responsibilities: _resolver cache initialization_. **/
	public constructor(options: CodingRuleSourceServicesCacheOptions) {
		this._project_root = options.project_root;
		this._filesystem_fallback = options.filesystem_fallback;
		this._source_io = options.source_io;
		this._property_bindings = options.property_bindings;
		this._registry_constructor = options.registry_constructor;
		this._typescript_ast_adapters = options.typescript_ast_adapters;
		this._path_adapter = options.path_adapter;
		this._services_by_resolver = new WeakMap();
	}

	/** Responsibilities: _resolver service lookup_. **/
	public for_resolver(resolver: SourceFileResolverContract): CodingRuleSourceServices {
		const services = this._services_by_resolver.get(resolver);
		if (services !== undefined) {
			return services;
		}
		const created = this.create_services({ resolver });
		this.remember_for_resolver({ resolver, services: created });
		return created;
	}

	/** Responsibilities: _resolver service storage_. **/
	public remember_for_resolver(entry: CodingRuleSourceServiceCacheEntry): void {
		this._services_by_resolver.set(entry.resolver, entry.services);
	}
}
