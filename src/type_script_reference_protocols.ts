import type { SourceFileResolverContract } from "src/core/project-source/types";
import type {
	TypeScriptCallReturnsContract,
	TypeScriptInstanceBindingNamesContract,
	TypeScriptInstanceBindingsContract,
	TypeScriptInstanceFilesContract,
	TypeScriptInstanceStoreContract,
	TypeScriptPropertyInstanceFilesContract,
	TypeScriptPropertyStateContract,
	TypeScriptReferenceFileIndexContract,
	TypeScriptReferenceIdentityContract,
	TypeScriptReferenceResolutionContract,
} from "src/model/protocols";
import type {
	TypeScriptAstReferenceSettingsOptions,
	TypeScriptAstSourceOptions,
	TypeScriptReferenceOwnerQueryKind,
} from "src/model/types";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type {
	DeclarationPredicatesContract,
	TypeScriptAstNodeObserverRegistryContract,
} from "src/parser/analysis/protocols";
import type { ProjectSourceIOContract } from "src/source_protocols";
import type {
	TypeScriptAstAdapterDependencies,
	TypeScriptAstTraversalAdapterProtocol,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptModuleExportsContract } from "src/type_script_module_protocols";
import type { CallableReferenceIdentity, RuleParameterName, TypeScriptPropertySide } from "src/types";
import type {
	TypeScriptCallReturnAnalysisContract,
	TypeScriptReferenceOwnershipContract,
} from "src/typescript_analysis_protocols";
import type ts from "typescript";

/** Responsibilities: _diagnostic message parameter behavior_. **/
export interface RuleParametersContract {
	value(name: RuleParameterName, rule_id: string): string;
	render(template: string, rule_id: string): string;
}

/** Responsibilities: _property declaration lookup dependencies_. **/
export type TypeScriptPropertyReferenceIdentityOptions = {
	readonly source_file: ts.SourceFile;
	readonly source_files: SourceFileResolverContract;
	readonly instance_files: TypeScriptInstanceFilesContract;
	readonly properties: TypeScriptPropertyInstanceFilesContract;
	readonly file_index: TypeScriptReferenceFileIndexContract;
	readonly this_receiver: TypeScriptThisReceiverContract;
	readonly ast_adapters: TypeScriptAstAdapterDependencies;
};

/** Responsibilities: _inherited method search options_. **/
export type TypeScriptInheritedMethodSearchOptions = {
	file: string;
	class_name: string;
	method: string;
	source_files: SourceFileResolverContract;
	module_exports: TypeScriptModuleExportsContract;
	ast_adapters: TypeScriptAstAdapterDependencies;
	seen: Set<string>;
};

/** Responsibilities: _inherited method search operations_. **/
export interface TypeScriptInheritedMethodSearchContract {
	file(): string;
	contains(): boolean;
}

/** Responsibilities: _inherited method lookup operations_. **/
export interface TypeScriptInheritedMethodsContract {
	file(file: string, class_name: string, method: string): string;
	contains(file: string, class_name: string, method: string): boolean;
}

/** Responsibilities: _imported property ownership_. **/
export interface TypeScriptImportedPropertyOwnerContract {
	property_owner(owner: string, property: string): string;
}

/** Responsibilities: _receiver ownership_, _property side_. **/
export interface TypeScriptThisReceiverContract {
	owner(expression: ts.Expression): string;
	side(expression: ts.Expression): TypeScriptPropertySide;
}

/** Responsibilities: _reference state initialization_. **/
export interface TypeScriptReferenceStateInitializationContract {
	initialize(): void;
}

/** Responsibilities: _reference initialization state_. **/
export type TypeScriptReferenceStateInitializationState = {
	readonly aliases: Map<string, string>;
	readonly function_identities: Map<string, CallableReferenceIdentity>;
	readonly instances: TypeScriptInstanceStoreContract;
	readonly property_state: TypeScriptPropertyStateContract;
	readonly ownership: TypeScriptReferenceOwnershipContract;
	readonly call_return_analysis: TypeScriptCallReturnAnalysisContract;
	readonly node_dispatcher: TypeScriptAstNodeObserverRegistryContract<void>;
};

/** Responsibilities: _reference initialization input_. **/
export type TypeScriptReferenceStateInitializationContext = {
	readonly source: TypeScriptAstSourceOptions;
	readonly reference_settings: TypeScriptAstReferenceSettingsOptions;
	readonly state: TypeScriptReferenceStateInitializationState;
	readonly ast_adapters: TypeScriptAstAdapterDependencies;
};

/** Responsibilities: _reference ownership declaration dependencies_. **/
export type TypeScriptReferenceOwnershipDeclarationOptions = {
	readonly declaration_predicates: DeclarationPredicatesContract;
	readonly declaration_names: TypeScriptInstanceBindingNamesContract;
	readonly instance_bindings: TypeScriptInstanceBindingsContract;
};

/** Responsibilities: _reference ownership alias dependencies_. **/
export type TypeScriptReferenceOwnershipAliasOptions = {
	readonly call_return_analysis: TypeScriptCallReturnAnalysisContract;
};

/** Responsibilities: _reference ownership dispatch dependencies_. **/
export type TypeScriptReferenceOwnershipDispatchOptions = {
	readonly ownership_node_dispatcher: TypeScriptAstNodeObserverRegistryContract<void>;
};

/** Responsibilities: _reference ownership dependency groups_. **/
export type TypeScriptReferenceOwnershipOptions = {
	readonly source: TypeScriptAstSourceOptions;
	readonly ast_adapters: TypeScriptAstAdapterDependencies;
	readonly traversal_adapter: TypeScriptAstTraversalAdapterProtocol;
	readonly declarations: TypeScriptReferenceOwnershipDeclarationOptions;
	readonly aliases: TypeScriptReferenceOwnershipAliasOptions;
	readonly dispatch: TypeScriptReferenceOwnershipDispatchOptions;
	readonly reference_settings: TypeScriptAstReferenceSettingsOptions;
};

/** Responsibilities: _expression owner context_. **/
export type TypeScriptReferenceExpressionOwnerContext = {
	readonly aliases: Map<string, string>;
	readonly instances: TypeScriptInstanceStoreContract;
	readonly property_state: TypeScriptPropertyStateContract;
	readonly imported_property_owner: TypeScriptImportedPropertyOwnerContract;
	readonly call_returns: TypeScriptCallReturnsContract;
	readonly reference_identity: TypeScriptReferenceIdentityContract;
	readonly this_receiver: TypeScriptThisReceiverContract;
	readonly initializer: TypeScriptReferenceStateInitializationContract;
	readonly ast_adapters: TypeScriptAstAdapterDependencies;
};

/** Responsibilities: _method reference ownership_. **/
export type TypeScriptMethodReferenceRequest = {
	readonly expression: ts.Expression;
};

/** Responsibilities: _member reference ownership_. **/
export type TypeScriptAccessReferenceRequest = {
	readonly expression: ts.AccessExpression;
};

/** Responsibilities: _reference owner mapping_. **/
export type TypeScriptReferenceOwnerRequest = {
	readonly kind: TypeScriptReferenceOwnerQueryKind;
	readonly expression: ts.Expression;
};

/** Responsibilities: _reference ownership resolver_. **/
export interface TypeScriptReferenceOwnerResolverContract {
	resolve_method_reference(request: TypeScriptMethodReferenceRequest): TypeScriptReferenceResolutionContract;
	resolve_owner(request: TypeScriptReferenceOwnerRequest): TypeScriptReferenceResolutionContract;
}

/** Responsibilities: _reference identity inputs_. **/
export type TypeScriptReferenceIdentityOptions = {
	readonly source_file: ts.SourceFile;
	readonly project_root: string;
	readonly source_files: SourceFileResolverContract;
	readonly source_io: ProjectSourceIOContract;
	readonly path_adapter: NodePathAdapterProtocol;
	readonly declaration_predicates: DeclarationPredicatesContract;
	readonly declaration_names: TypeScriptInstanceBindingNamesContract;
};
