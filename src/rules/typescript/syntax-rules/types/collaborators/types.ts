import type { RuleContextContract } from "src/linting/types";
import type { ModuleBindingAdapterProtocol } from "src/project_protocols";
import type { TypeScriptNameMap } from "src/rules/typescript/syntax-rules/types/types";
import type {
	TypeScriptAstCallableDeclarationAdapterProtocol,
	TypeScriptAstMemberDeclarationAdapterProtocol,
	TypeScriptAstNamedDeclarationAdapterProtocol,
} from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type { TypeScriptModuleExportsContract } from "src/type_script_module_protocols";
import type ts from "typescript";

/** Responsibilities: _zero-argument constructor AST adapter inputs_. **/
export type ZeroArgumentConstructorAstAdapters = {
	readonly callables: TypeScriptAstCallableDeclarationAdapterProtocol;
	readonly members: TypeScriptAstMemberDeclarationAdapterProtocol;
	readonly named_declarations: TypeScriptAstNamedDeclarationAdapterProtocol;
	readonly expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	readonly module_bindings: ModuleBindingAdapterProtocol;
};

/** Responsibilities: _named declaration matching query_. **/
export type NamedDeclarationQuery = {
	readonly node: ts.Node;
	readonly expected_name: string;
};

/** Responsibilities: _binding classification query_. **/
export type BindingClassificationQuery = { readonly binding: ts.Node };

/** Responsibilities: _import binding classification query_. **/
export type ImportBindingClassificationQuery = {
	readonly binding: ts.Node;
	readonly is_namespace: boolean;
};

/** Responsibilities: _binding candidate predicate_. **/
export type CallableBindingMatch = (binding: ts.Node) => boolean;

/** Responsibilities: _expected name query_. **/
export type ExpectedNameQuery = { readonly expected_name: string };

/** Responsibilities: _lexical binding lookup_. **/
export type ScopeBindingQuery = {
	readonly name: string;
	readonly expression: ts.Node;
};

/** Responsibilities: _local class binding lookup_. **/
export type LocalClassBindingQuery = {
	readonly class_name: string;
	readonly expression: ts.Node;
};

/** Responsibilities: _import binding lookup_. **/
export type ImportBindingQuery = {
	readonly name: string;
	readonly expression: ts.Node;
	readonly is_namespace: boolean;
};

/** Responsibilities: _constructor scope bindings_. **/
export interface ConstructorScopeBindingsContract {
	local_class_binding(query: LocalClassBindingQuery): boolean;
	import_binding(query: ImportBindingQuery): boolean;
}

/** Responsibilities: _scope declaration index_. **/
export interface ConstructorScopeDeclarationIndexContract {
	scope_declarations(scope: ts.Node): readonly ts.Node[];
}

/** Responsibilities: _named project class lookup_. **/
export type NamedProjectClassQuery = {
	readonly class_name: string;
	readonly expression: ts.Node;
	readonly context: RuleContextContract;
};

/** Responsibilities: _namespace project class lookup_. **/
export type NamespaceProjectClassQuery = {
	readonly namespace_name: string;
	readonly class_name: string;
	readonly expression: ts.Node;
	readonly context: RuleContextContract;
};

/** Responsibilities: _project class expression lookup_. **/
export type ProjectClassQuery = {
	readonly expression: ts.Expression;
	readonly context: RuleContextContract;
};

/** Responsibilities: _named imported project class lookup_. **/
export type NamedImportedProjectClassQuery = { readonly class_name: string };

/** Responsibilities: _namespace import classification_. **/
export type NamespaceImportClassification = {
	readonly is_namespace_import: boolean;
	readonly module_specifier: string;
};

/** Responsibilities: _namespace imported project class lookup_. **/
export type NamespaceImportedProjectClassQuery = {
	readonly namespace_name: string;
	readonly class_name: string;
};

/** Responsibilities: _project class import resolution_. **/
export interface TypeScriptProjectModuleBindingsContract {
	named_import_class(query: NamedImportedProjectClassQuery): boolean;
	namespace_import_class(query: NamespaceImportedProjectClassQuery): boolean;
}

/** Responsibilities: _project import declaration lookup_. **/
export type ProjectImportStatementLookup = {
	readonly statement: ts.ImportDeclaration;
	readonly class_name: string;
};

/** Responsibilities: _project class import symbol resolution_. **/
export type ProjectClassImportSymbolQuery = {
	readonly clause: ts.ImportClause;
	readonly local_class_name: string;
	readonly module_file: string;
};

/** Responsibilities: _named project class import resolution_. **/
export type NamedProjectClassImportQuery = {
	readonly named_bindings: ts.NamedImports;
	readonly local_class_name: string;
	readonly module_file: string;
};

/** Responsibilities: _project class binding query_. **/
export interface ProjectClassBindingsContract {
	project_class(query: ProjectClassQuery): boolean;
}

/** Responsibilities: _collaborator import query_. **/
export type TypeScriptCollaboratorImportQuery = {
	readonly declaration: ts.ImportDeclaration;
	readonly local_alias: string;
};

/** Responsibilities: _concrete collaborator shadow query_. **/
export type ConcreteCollaboratorShadowQuery = {
	readonly creation_expression: ts.NewExpression;
	readonly owning_method: ts.MethodDeclaration;
	readonly candidate_class_name: string;
};

/** Responsibilities: _concrete collaborator contract usage_. **/
export type ConcreteCollaboratorUsageQuery = {
	readonly method_creation: ts.NewExpression;
	readonly owning_method: ts.MethodDeclaration;
	readonly contracts: TypeScriptNameMap;
	readonly module_resolver: TypeScriptModuleExportsContract;
};
