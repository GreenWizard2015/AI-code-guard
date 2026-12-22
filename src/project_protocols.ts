import type { DocumentationExampleSourceFiles } from "documentation_validation/types";
import type { LintReportMode, LintReportOptions } from "src/lint_execution_types";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { LintExecutionReport } from "src/runtime_types";
import type { AstLanguage } from "src/types";
import type ts from "typescript";

/** Responsibilities: _source declaration name categories_. **/
export type SourceNameClassification = {
	readonly protocol_names: string[];
	readonly contract_names: string[];
	readonly interface_names: string[];
};

/** Responsibilities: _file path identity_, _file role classification_. **/
export interface LintFileNameContract {
	value(): string;
	functions_file(): boolean;
	test(): boolean;
	product(): boolean;
	language(): AstLanguage;
}

/** Responsibilities: _project path relationship_, _directory membership_. **/
export interface ProjectPathRelationContract {
	inside_root(): boolean;
	path(): string;
	strictly_nested(): boolean;
	contains_any_directory(names: ReadonlySet<string>): boolean;
}

/** Responsibilities: _documentation example lint execution_. **/
export interface DocumentationExampleLintConfigurationContract {
	lint_report(options: LintReportOptions, mode: LintReportMode): LintExecutionReport;
}

/** Responsibilities: _documentation example execution inputs_. **/
export type DocumentationExampleRunOptions = {
	readonly repo_root: string;
	readonly source_path: string;
	readonly rule_id: string;
	readonly source_files: DocumentationExampleSourceFiles;
	readonly configuration: DocumentationExampleLintConfigurationContract;
	readonly path_adapter: NodePathAdapterProtocol;
};

/** Responsibilities: _module binding classification_. **/
export interface ModuleBindingAdapterProtocol {
	dynamic_import_call(node: ts.Node): boolean;
	is_export_declaration(node: ts.Node): node is ts.ExportDeclaration;
	is_import_clause(node: ts.Node): node is ts.ImportClause;
	is_import_declaration(node: ts.Node): node is ts.ImportDeclaration;
	import_equals_declaration(node: ts.Node): boolean;
	external_module_reference(node: ts.Node): boolean;
	is_import_specifier(node: ts.Node): node is ts.ImportSpecifier;
	is_named_exports(node: ts.Node): node is ts.NamedExports;
	is_named_imports(node: ts.Node): node is ts.NamedImports;
	is_namespace_import(node: ts.Node): node is ts.NamespaceImport;
}

/** Responsibilities: _TypeScript type node classification_. **/
export interface TypeScriptAstTypeNodeAdapterProtocol {
	unknown_type_node(): ts.KeywordTypeNode;
	is_type_node(node: ts.Node): node is ts.TypeNode;
	is_type_literal(node: ts.Node): node is ts.TypeLiteralNode;
	mapped_type_parameters(node: ts.Node): readonly ts.TypeParameterDeclaration[];
	is_array_type(node: ts.Node): node is ts.ArrayTypeNode;
	is_intersection_type(node: ts.Node): node is ts.IntersectionTypeNode;
	type_operator_operation(node: ts.Node): string;
	is_literal_type(node: ts.Node): node is ts.LiteralTypeNode;
	is_parenthesized_type(node: ts.Node): node is ts.ParenthesizedTypeNode;
	is_qualified_name(node: ts.Node): node is ts.QualifiedName;
	is_type_reference(node: ts.Node): node is ts.TypeReferenceNode;
	is_union_type(node: ts.Node): node is ts.UnionTypeNode;
}
