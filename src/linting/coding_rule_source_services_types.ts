import type { ASTVerifierRegistryContract } from "src/ast_verifier_protocols";
import type { SourceFileResolverContract } from "src/core/project-source/types";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { TypeScriptAstNodeObserverRegistryConstructorContract } from "src/parser/analysis/protocols";
import type {
	AstPropertyBindingIndexContract,
	AstPropertySourceIndexContract,
	ProjectSourceIOContract,
} from "src/source_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptModuleExportsContract } from "src/type_script_module_protocols";

export type CodingRuleSourceServices = {
	module_exports: TypeScriptModuleExportsContract;
	source_index: AstPropertySourceIndexContract;
	node_rules: ASTVerifierRegistryContract;
};

/** Responsibilities: _coding-rule source-services cache construction_. **/
export type CodingRuleSourceServicesCacheOptions = {
	readonly project_root: string;
	readonly filesystem_fallback: boolean;
	readonly source_io: ProjectSourceIOContract;
	readonly property_bindings: AstPropertyBindingIndexContract;
	readonly registry_constructor: TypeScriptAstNodeObserverRegistryConstructorContract;
	readonly typescript_ast_adapters: TypeScriptAstAdapterDependencies;
	readonly path_adapter: NodePathAdapterProtocol;
};

export type CodingRuleSourceResolverRequest = {
	resolver: SourceFileResolverContract;
};

export type CodingRuleSourceServiceCacheEntry = {
	resolver: SourceFileResolverContract;
	services: CodingRuleSourceServices;
};
