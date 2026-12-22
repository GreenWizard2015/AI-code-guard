import type { SourceFileResolverContract } from "src/core/project-source/types";
import type { RuleContextContract } from "src/linting/types";
import type { DeclarationPredicatesContract } from "src/parser/analysis/protocols";
import type {
	CompositeStateTypeRulesContract,
	ExpressionNamesContract,
	NullableTypeRulesContract,
} from "src/runtime_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { ModulePathResolverContract } from "src/type_script_module_protocols";
import type { TypeScriptModuleExportsContract } from "src/type_script_module_protocols";
import type {
	TypeScriptOperatorPrecedenceContract,
	TypeScriptVariableDeclarationIndexContract,
} from "src/typescript_analysis_protocols";
import type { TypeScriptExpressionContainersContract } from "src/typescript_analysis_protocols";
import type {
	TypeScriptExpressionAliasesContract,
	TypeScriptExpressionRuleContract,
	TypeScriptObjectAliasDeclarationIndexContract,
	TypeScriptTypeAliasesContract,
} from "src/typescript_runtime_protocols";
import type ts from "typescript";

/** Responsibilities: _type shape member classification_. **/
export type TypeShapeMemberKind = {
	readonly callable: boolean;
	readonly data: boolean;
	readonly method: boolean;
};

export type BlockDeclarationNames = ReadonlySet<string>;
export type CallableInlineTypeParentCheck = (node: ts.Node) => boolean;
export type DictionaryAliasExpansion = {
	readonly aliases: readonly ts.TypeAliasDeclaration[];
	readonly names: Set<string>;
};
export type ImportedAliasLookup = {
	readonly binding: ts.ImportSpecifier;
	readonly module_path: string;
	readonly context: RuleContextContract;
};
export type ImportedBindingCollection = {
	readonly imported_names: Set<string>;
	readonly bindings: ts.NamedImports;
	readonly module_path: string;
	readonly context: RuleContextContract;
};
export type ImportDeclarationCollection = {
	readonly imported_names: Set<string>;
	readonly source_file: ts.SourceFile;
	readonly statement: ts.Statement;
	readonly context: RuleContextContract;
};
export type ImportedDictionaryLookup = { readonly source_file: ts.SourceFile; readonly context: RuleContextContract };

export type DynamicCallRuleRequest = {
	readonly call: ts.CallExpression;
	readonly context: RuleContextContract;
};
export type UnionLimitRuleRequest = {
	readonly candidate: ts.UnionTypeNode;
	readonly context: RuleContextContract;
};
export type TestExceptionRuleRequest = {
	readonly candidate: ts.Node;
	readonly context: RuleContextContract;
};

/** Responsibilities: _TypeScript type-rule dependencies_. **/
export interface TypeScriptBooleanIdentityAnalysisContract {
	identity_expression(candidate_expression: ts.Expression): boolean;
	identity_return(branch_node: ts.IfStatement): boolean;
	repeated_branch(branch_node: ts.IfStatement): boolean;
}

/** Responsibilities: _local binding shadow detection_. **/
export interface TypeScriptLocalBindingShadowingContract {
	shadowed_local(local_candidate: ts.Node, local_owner: ts.Node, local_name: string): boolean;
	shadowed_parameter(parameter_candidate: ts.Node, parameter_owner: ts.Node, parameter_name: string): boolean;
}

/** Responsibilities: _rest-union imported alias lookup_. **/
export interface RestUnionImportedAliasesContract {
	aliases_for(
		source_file: ts.SourceFile,
		module_path: ModulePathResolverContract,
		source_resolver: SourceFileResolverContract,
	): RestUnionAliasDeclarations;
}

/** Responsibilities: _TypeScript declaration indexes_. **/
export type TypeScriptTypeRuleIndexOptions = {
	readonly variable_declaration_index: TypeScriptVariableDeclarationIndexContract;
	readonly declaration_index: TypeScriptObjectAliasDeclarationIndexContract;
	readonly declaration_predicates: DeclarationPredicatesContract;
};

/** Responsibilities: _TypeScript alias rules_. **/
export type TypeScriptTypeRuleAliasOptions = {
	readonly type_aliases: TypeScriptTypeAliasesContract;
	readonly rest_union_aliases: RestUnionImportedAliasesContract;
};

/** Responsibilities: _TypeScript expression rules_. **/
export type TypeScriptTypeRuleExpressionOptions = {
	readonly expression_declaration_rules: TypeScriptExpressionRuleContract;
	readonly expression_operator_rules: TypeScriptExpressionRuleContract;
	readonly getattr_aliases: TypeScriptExpressionAliasesContract;
	readonly setattr_aliases: TypeScriptExpressionAliasesContract;
	readonly expression_names: ExpressionNamesContract;
	readonly expression_containers: TypeScriptExpressionContainersContract;
	readonly operator_precedence: TypeScriptOperatorPrecedenceContract;
	readonly boolean_identity_analysis: TypeScriptBooleanIdentityAnalysisContract;
};

/** Responsibilities: _TypeScript rule composition_. **/
export type TypeScriptTypeRulesOptions = {
	readonly indexes: TypeScriptTypeRuleIndexOptions;
	readonly aliases: TypeScriptTypeRuleAliasOptions;
	readonly expressions: TypeScriptTypeRuleExpressionOptions;
	readonly ast_adapters: TypeScriptAstAdapterDependencies;
};

/** Responsibilities: _TypeScript boundary-rule dependencies_. **/
export type TypeScriptBoundaryRuleAppenderOptions = {
	readonly nullable_type_rules: NullableTypeRulesContract;
	readonly composite_state_type: CompositeStateTypeRulesContract;
	readonly variable_declaration_index: TypeScriptVariableDeclarationIndexContract;
	readonly declaration_index: TypeScriptObjectAliasDeclarationIndexContract;
	readonly declaration_predicates: DeclarationPredicatesContract;
	readonly expression_declaration_rules: TypeScriptExpressionRuleContract;
	readonly expression_operator_rules: TypeScriptExpressionRuleContract;
	readonly getattr_aliases: TypeScriptExpressionAliasesContract;
	readonly setattr_aliases: TypeScriptExpressionAliasesContract;
	readonly expression_names: ExpressionNamesContract;
};

export type CallableNamedFieldIndex = (owner: ts.Node) => ReadonlyMap<string, ts.Node>;
export type CallableMatchingAliasFields = (fields: ReadonlyMap<string, ts.Node>, names: readonly string[]) => boolean;

export type RestUnionAliasDeclarations = ReadonlyMap<string, ts.TypeAliasDeclaration>;
export type RestUnionResolverAliasCache = WeakMap<SourceFileResolverContract, RestUnionAliasDeclarations>;
export type RestUnionSourceAliasCache = WeakMap<ts.SourceFile, RestUnionAliasDeclarations>;
export type RestUnionSourceModuleCache = WeakMap<ModulePathResolverContract, RestUnionResolverAliasCache>;
export type RestUnionPreparedAliasCache = WeakMap<ts.SourceFile, RestUnionSourceModuleCache>;
export type RestUnionSourceAliasesOptions = {
	source_file: ts.SourceFile;
	module_path: ModulePathResolverContract;
	source_resolver: SourceFileResolverContract;
	alias_cache: RestUnionSourceAliasCache;
	local_aliases: RestUnionAliasDeclarations;
	typescript: TypeScriptModuleAdapterDependencies;
};
export type FiniteVariantMembers = Set<string>;
export type FiniteVariantIndex = Map<string, FiniteVariantMembers>;
export type FiniteVariantDiscriminantIndex = Map<string, string>;
export type FiniteVariantLiteralFields = ReadonlyMap<string, string>;
export type FiniteVariantLiteralFieldIndex = Map<string, FiniteVariantLiteralFields>;
/** Responsibilities: _finite type member lookup_, _discriminant ownership_. **/
export type FiniteVariantSourceIndex = {
	readonly members: FiniteVariantIndex;
	readonly discriminants: FiniteVariantDiscriminantIndex;
};
export type FiniteVariantNodeList = readonly ts.TypeNode[];
export type FiniteVariantImportList = readonly ts.ImportSpecifier[];
export type FiniteVariantSourceCache = WeakMap<ts.SourceFile, FiniteVariantSourceIndex>;
export type FiniteVariantImportNames = Map<string, string>;
/** Responsibilities: _finite-variant switch application_. **/
export interface FiniteVariantSwitchAnalysisContract {
	append_switch(node: ts.SwitchStatement, context: RuleContextContract): void;
}
/** Responsibilities: _switch source identity_, _finite source member lookup_. **/
export interface FiniteVariantSwitchSourceAnalysisContract {
	owner(node: ts.Node): ts.Node;
	source_name(node: ts.Expression): string;
	source_type(owner: ts.Node, name: string): string;
	target_type(owner: ts.Node): string;
	source_variants(node: ts.SwitchStatement, owner: ts.Node): FiniteVariantMembers;
}

/** Responsibilities: _discriminated union literal indexing_. **/
export interface FiniteVariantDiscriminatedUnionIndexContract {
	reset_source(): void;
	append_literals(node: ts.Node): void;
	append_unions(union_declarations: readonly ts.TypeAliasDeclaration[], index: FiniteVariantSourceIndex): void;
}

/** Responsibilities: _enum member identity lookup_. **/
export interface FiniteVariantEnumIndexContract {
	read(node: ts.EnumDeclaration): void;
	members(): FiniteVariantMembers;
}

export type AdapterNameSet = ReadonlySet<string>;
export type AdapterNameCache = WeakMap<ts.SourceFile, AdapterNameSet>;

/** Responsibilities: _adapter dependency field policy_. **/
export interface AdapterDependencyFieldCountPolicyContract {
	protocol_names(source_file: ts.SourceFile): AdapterNameSet;
	exempt(node: ts.Node): boolean;
}
export type TypeScriptMemberSet = Set<string>;
export type TypeScriptNameMap = Map<string, TypeScriptMemberSet>;
export type TypeScriptMutableClasss = Map<string, TypeScriptNameMap>;
export type TypeScriptImportedImplementationIndex = Map<string, TypeScriptNameMap>;
/** Responsibilities: _collaborator method ownership_, _contract usage analysis_. **/
export interface ConcreteCollaboratorCreationAnalysisContract {
	owner(creation_candidate: ts.Node): ts.Node;
	method_uses_contract(
		method_creation: ts.NewExpression,
		owning_method: ts.MethodDeclaration,
		collaborator_class: string,
		contracts: TypeScriptNameMap,
		module_resolver: TypeScriptModuleExportsContract,
	): boolean;
}
/** Responsibilities: _collaborator contract indexing_, _implementation member lookup_. **/
export interface TypeScriptCollaboratorTypeIndexContract {
	prepare(): void;
	for_class(class_name: string): TypeScriptNameMap;
}
/** Responsibilities: _contract membership preparation_, _implementation member lookup_. **/
export interface TypeScriptImplementedTypeIndexContract {
	prepare(source_file: ts.SourceFile): void;
	implemented_members(class_name: string, contract_name: string): ReadonlySet<string>;
}
/** Responsibilities: _typed collaborator creation metadata_. **/
export type TypeScriptCreationAlias = {
	readonly creation: ts.NewExpression;
	readonly methods: TypeScriptMemberSet;
};
export type TypeScriptCreationAliasIndex = Map<string, TypeScriptCreationAlias>;
/** Responsibilities: _AST child visitation_. **/
export type CallableTypeScriptAstNodeVisitor = (child: ts.Node) => void;

/** Responsibilities: _nested generic state marking_. **/
export type CallableNestedGenericMarker = () => void;
