import type { ModuleBindingAdapterProtocol } from "src/project_protocols";
import type { TypeScriptAstTypeNodeAdapterProtocol } from "src/project_protocols";
import type {
	TypeScriptAstCallableDeclarationAdapterProtocol,
	TypeScriptAstMemberDeclarationAdapterProtocol,
	TypeScriptAstNamedDeclarationAdapterProtocol,
} from "src/type_script_ast_declaration_adapter_protocols";
import type {
	TypeScriptAstExpressionLiteralAdapterProtocol,
	TypeScriptAstExpressionShapeAdapterProtocol,
	TypeScriptAstExpressionWrapperAdapterProtocol,
} from "src/type_script_ast_expression_adapter_protocols";
import type {
	TypeScriptAstControlStatementAdapterProtocol,
	TypeScriptAstLoopStatementAdapterProtocol,
} from "src/type_script_ast_statement_adapter_protocols";
import type { TypeScriptModuleJsonConfigurationAdapterProtocol } from "src/type_script_config_adapter_protocols";
import type {
	CallableTypeScriptAstChildVisitor,
	TypeScriptModuleCallableDeclarationAdapterProtocol,
	TypeScriptModuleDeclarationStructureAdapterProtocol,
	TypeScriptModuleExpressionConstructionAdapterProtocol,
	TypeScriptModuleExpressionShapeAdapterProtocol,
	TypeScriptModuleImportAdapterProtocol,
	TypeScriptModuleMatchResultAdapterProtocol,
	TypeScriptModuleMemberDeclarationAdapterProtocol,
	TypeScriptModuleStatementAdapterProtocol,
	TypeScriptModuleSyntaxAdapterProtocol,
	TypeScriptModuleTraversalAdapterProtocol,
	TypeScriptTypeSyntaxClassifierAdapterProtocol,
} from "src/type_script_module_match_adapter_protocols";
import type ts from "typescript";
/** Responsibilities: _TypeScript AST metadata operations_. **/
export interface TypeScriptAstMetadataAdapterProtocol {
	is_statement(node: ts.Node): node is ts.Statement;
	flatten_diagnostic_chain(message: ts.DiagnosticMessageChain, newline: string): string;
	flatten_diagnostic_text(message: string, newline: string): string;
	documentation_text(node: ts.Node, source_file: ts.SourceFile): string;
}

/** Responsibilities: _TypeScript source token classification_. **/
export type TypeScriptSourceTextTokenKind = "comment" | "string";

/** Responsibilities: _TypeScript source token spans_. **/
export type TypeScriptSourceTextToken = {
	readonly start: number;
	readonly end: number;
	readonly kind: TypeScriptSourceTextTokenKind;
};

/** Responsibilities: _TypeScript expression token identity_. **/
export type TypeScriptExpressionToken = {
	readonly kind: number;
	readonly text: string;
	readonly value: string;
};

/** Responsibilities: _TypeScript source token scanning_. **/
export interface TypeScriptSourceTokenScannerAdapterProtocol {
	tokens(source_text: string): readonly TypeScriptSourceTextToken[];
	expression_tokens(source_text: string): readonly TypeScriptExpressionToken[];
}

/** Responsibilities: _child traversal callbacks_. **/
export interface TypeScriptModuleTraversalResultVisitorContract<Value, Result> {
	found(value: Value): Result;
	continue(): Result;
}

/** Responsibilities: _child traversal state_. **/
export interface TypeScriptModuleTraversalResultContract<Value> {
	visit<Result>(visitor: TypeScriptModuleTraversalResultVisitorContract<Value, Result>): Result;
}

/** Responsibilities: _child traversal visitation_. **/
export interface TypeScriptModuleChildTraversalVisitorContract<Result> {
	visit_node(node: ts.Node): TypeScriptModuleTraversalResultContract<Result>;
	visit_nodes(nodes: ts.NodeArray<ts.Node>): TypeScriptModuleTraversalResultContract<Result>;
}

/** Responsibilities: _TypeScript syntax-tree child traversal_. **/
export interface TypeScriptAstTraversalAdapterProtocol {
	for_each_child(node: ts.Node, visit: CallableTypeScriptAstChildVisitor): void;
	visit_each_child<T extends ts.Node>(node: T, visitor: ts.Visitor, context: ts.TransformationContext): T;
	visit_expression(node: ts.Expression, visitor: ts.Visitor): ts.Expression;
}

/** Responsibilities: _TypeScript modifier classification_. **/
export interface TypeScriptAstModifierAdapterProtocol {
	modifiers(node: ts.Node): readonly ts.Modifier[];
	static_modifier_present(node: ts.Node): boolean;
}

/** Responsibilities: _TypeScript source construction_. **/
export type TypeScriptSourceKind = "typescript" | "typescript-jsx";
/** Responsibilities: _TypeScript source-file construction_. **/
export interface TypeScriptSourceFileAdapterProtocol {
	source_file(file_name: string, text: string, set_parent_nodes: boolean, kind: TypeScriptSourceKind): ts.SourceFile;
}

/** Responsibilities: _worker source-file result values_. **/
export type TypeScriptWorkerSourceFileStatus = "parsed" | "failure";
export type TypeScriptWorkerSourceFileResult = {
	readonly status: TypeScriptWorkerSourceFileStatus;
	readonly name: string;
	readonly message: string;
	readonly stack: string;
};

/** Responsibilities: _worker source parsing_. **/
export interface TypeScriptWorkerSourceFileAdapterProtocol extends TypeScriptSourceFileAdapterProtocol {
	worker_source_file(
		file_name: string,
		text: string,
		set_parent_nodes: boolean,
		kind: TypeScriptSourceKind,
	): TypeScriptWorkerSourceFileResult;
}

/** Responsibilities: _TypeScript compiler semantic checks_. **/
export interface TypeScriptCompilerSemanticsAdapterProtocol {
	async_callable(node: ts.Node): boolean;
	constant_variable_list(node: ts.VariableDeclarationList): boolean;
	function_scoped(node: ts.VariableDeclarationList): boolean;
	assignment_operator(operator: ts.BinaryOperatorToken): boolean;
	simple_assignment_operator(node: ts.BinaryOperatorToken): boolean;
}

/** Responsibilities: _TypeScript identifier construction_. **/
export interface TypeScriptAstIdentifierFactoryAdapterProtocol {
	identifier(name: string): ts.Identifier;
}

/** Responsibilities: _TypeScript object literal construction_. **/
export interface TypeScriptAstObjectLiteralFactoryAdapterProtocol {
	object_literal(properties: readonly ts.ObjectLiteralElementLike[]): ts.ObjectLiteralExpression;
	property_assignment(name: string, initializer: ts.Expression): ts.PropertyAssignment;
}

/** Responsibilities: _TypeScript expression construction_. **/
export interface TypeScriptAstExpressionFactoryAdapterProtocol {
	update_property_access(node: ts.PropertyAccessExpression, name: string): ts.PropertyAccessExpression;
	property_access_expression(expression: ts.Expression, name: string): ts.PropertyAccessExpression;
	call_expression(expression: ts.Expression, args: readonly ts.Expression[]): ts.CallExpression;
	string_literal(text: string): ts.StringLiteral;
}

/** Responsibilities: _TypeScript source transformation_. **/
export interface TypeScriptSourceTransformAdapterProtocol {
	transformation_result(
		source: ts.SourceFile,
		transformers: readonly ts.TransformerFactory<ts.SourceFile>[],
	): ts.TransformationResult<ts.SourceFile>;
	print_file(source: ts.SourceFile): string;
	transpile_module(
		source: string,
		file_name: string,
		transformers: readonly ts.TransformerFactory<ts.SourceFile>[],
	): string;
}

/** Responsibilities: _AST compiler dependency groups_. **/
export type TypeScriptAstCompilerDependencies = {
	readonly source_files: TypeScriptWorkerSourceFileAdapterProtocol;
	readonly source_transforms: TypeScriptSourceTransformAdapterProtocol;
	readonly compiler_semantics: TypeScriptCompilerSemanticsAdapterProtocol;
	readonly traversal: TypeScriptAstTraversalAdapterProtocol;
	readonly factories: TypeScriptAstFactoryAdapterProtocol;
	readonly modifiers: TypeScriptAstModifierAdapterProtocol;
};

/** Responsibilities: _AST analysis dependency groups_. **/
export type TypeScriptAstModuleAnalysisDependencies = {
	readonly module_bindings: ModuleBindingAdapterProtocol;
	readonly type_nodes: TypeScriptAstTypeNodeAdapterProtocol;
};

/** Responsibilities: _AST source-inspection dependency groups_. **/
export type TypeScriptAstSourceInspectionDependencies = {
	readonly metadata: TypeScriptAstMetadataAdapterProtocol;
	readonly source_text_scanner: TypeScriptSourceTokenScannerAdapterProtocol;
};

/** Responsibilities: _AST adapter dependency assembly_. **/
export type TypeScriptAstAdapterDependencies = {
	readonly standard_type_names: ReadonlySet<string>;
	readonly typescript: TypeScriptModuleAdapterDependencies;
	readonly compiler: TypeScriptAstCompilerDependencies;
	readonly module_analysis: TypeScriptAstModuleAnalysisDependencies;
	readonly source_inspection: TypeScriptAstSourceInspectionDependencies;
	readonly expressions: TypeScriptAstExpressionAdapterDependencies;
	readonly declarations: TypeScriptAstDeclarationAdapterDependencies;
	readonly statements: TypeScriptAstStatementAdapterDependencies;
};

/** Responsibilities: _AST adapter bundle access_. **/
export interface TypeScriptAstAdapterBundleAdapterProtocol {
	dependencies(): TypeScriptAstAdapterDependencies;
	traversal_adapter(): TypeScriptAstTraversalAdapterProtocol;
}

/** Responsibilities: _TypeScript AST factory operations_. **/
export interface TypeScriptAstFactoryAdapterProtocol
	extends TypeScriptAstIdentifierFactoryAdapterProtocol,
		TypeScriptAstObjectLiteralFactoryAdapterProtocol,
		TypeScriptAstExpressionFactoryAdapterProtocol {}

/** Responsibilities: _callable declaration contract_. **/
export interface TypeScriptCallableDeclarationContract {
	parameters(): ts.NodeArray<ts.ParameterDeclaration>;
	body_state(): TypeScriptCallableBodyStateContract;
}

/** Responsibilities: _callable body state_. **/
export interface TypeScriptCallableBodyStateVisitorContract<Result> {
	present(body: ts.Node): Result;
	absent(): Result;
}

/** Responsibilities: _callable body state contract_. **/
export interface TypeScriptCallableBodyStateContract {
	visit<Result>(visitor: TypeScriptCallableBodyStateVisitorContract<Result>): Result;
}

/** Responsibilities: _callable expression contract_. **/
export interface TypeScriptCallableExpressionContract {
	expression(): ts.FunctionLikeDeclaration;
	parameters(): ts.NodeArray<ts.ParameterDeclaration>;
	body(): ts.Node;
}

/** Responsibilities: _constant alias declaration contract_. **/
export interface TypeScriptConstIdentifierAliasContract {
	declaration(): ts.VariableDeclaration;
	initializer(): ts.Identifier;
}

/** Responsibilities: _initialized variable binding_. **/
export type TypeScriptInitializedNamedVariableData = {
	readonly declaration: ts.VariableDeclaration;
	readonly name: ts.Identifier;
	readonly initializer: ts.Expression;
};

/** Responsibilities: _named property declaration contract_. **/
export interface TypeScriptNamedPropertyDeclarationContract {
	declaration(): ts.PropertyDeclaration;
	name(): ts.Identifier;
}

/** Responsibilities: _named function body data_. **/
export type TypeScriptNamedFunctionBodyData = {
	readonly declaration: ts.FunctionDeclaration;
	readonly name: ts.Identifier;
	readonly body: ts.FunctionBody;
};

/** Responsibilities: _new identifier expression contract_. **/
export interface TypeScriptNewIdentifierExpressionContract {
	expression(): ts.NewExpression;
	constructor_name(): ts.Identifier;
}

/** Responsibilities: _supported property name contract_. **/
export interface TypeScriptSupportedPropertyNameContract {
	text(): string;
}

/** Responsibilities: _binding analysis adapter protocol_. **/
export interface TypeScriptBindingAnalysisAdapterProtocol {
	dynamic_import_call(node: ts.CallExpression): boolean;
	callable_expression(
		expression: ts.Expression,
	): TypeScriptModuleMatchResultAdapterProtocol<TypeScriptCallableExpressionContract>;
	collection_literal(node: ts.Expression): boolean;
	const_identifier_alias(
		declaration: ts.VariableDeclaration,
	): TypeScriptModuleMatchResultAdapterProtocol<TypeScriptConstIdentifierAliasContract>;
	initialized_named_variable(
		node: ts.Node,
	): TypeScriptModuleMatchResultAdapterProtocol<TypeScriptInitializedNamedVariableData>;
	named_property(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<TypeScriptNamedPropertyDeclarationContract>;
	named_function_body(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<TypeScriptNamedFunctionBodyData>;
	new_identifier_expression(
		node: ts.Expression,
	): TypeScriptModuleMatchResultAdapterProtocol<TypeScriptNewIdentifierExpressionContract>;
	optional_chain_access(expression: ts.Expression): boolean;
	supported_property_name(
		node: ts.Node,
	): TypeScriptModuleMatchResultAdapterProtocol<TypeScriptSupportedPropertyNameContract>;
	typed_binding<T>(node: ts.Node, visitor: TypeScriptTypedBindingVisitorContract<T>): T;
}

/** Responsibilities: _TypeScript module analysis_. **/
export interface TypeScriptModuleAnalysisAdapterProtocol {
	type_alias_declaration(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.TypeAliasDeclaration>;
	string_specifier_import(
		node: ts.Node,
	): TypeScriptModuleMatchResultAdapterProtocol<TypeScriptModuleImportWithStringSpecifierContract>;
	builtin_module_specifier<T>(
		node: ts.Node,
		method_name: string,
		visitor: TypeScriptModuleSpecifierVisitorContract<T>,
	): T;
	non_runtime_syntax(node: ts.Node): boolean;
	declaration_binding_name(identifier: ts.Identifier): boolean;
	named_node_name(identifier: ts.Identifier): boolean;
	property_name_reference(identifier: ts.Identifier): boolean;
	module_declaration(node: ts.Node): boolean;
	type_only_declaration(node: ts.Node): boolean;
	import_export(node: ts.Node): boolean;
	type_only_import(node: ts.Node): boolean;
	variable_initializer(node: ts.Node): boolean;
}

/** Responsibilities: _named TypeScript syntax positions_. **/
export interface TypeScriptNamedNodeAdapterProtocol {
	declaration_binding_name(node: ts.Identifier): boolean;
	named_node_position(node: ts.Identifier): boolean;
}

/** Responsibilities: _standard type catalog_. **/
export interface TypeScriptStandardTypesAdapterProtocol {
	excluded_names(): ReadonlySet<string>;
}

/** Responsibilities: _module specifier state visitation_. **/
export interface TypeScriptModuleSpecifierVisitorContract<T> {
	found(specifier: string): T;
	not_found(): T;
}

/** Responsibilities: _static import declaration contract_. **/
export interface TypeScriptModuleImportWithStringSpecifierContract {
	declaration(): ts.ImportDeclaration;
	module_specifier(): ts.StringLiteral;
}

/** Responsibilities: _typed binding state visitation_. **/
export interface TypeScriptTypedBindingVisitorContract<T> {
	typed(name: ts.Node, type: ts.TypeNode): T;
	untyped(): T;
}
export type TypeScriptModuleAdapterDependencies = {
	readonly json_configuration: TypeScriptModuleJsonConfigurationAdapterProtocol;
	readonly source_files: TypeScriptWorkerSourceFileAdapterProtocol;
	readonly traversal: TypeScriptModuleTraversalAdapterProtocol;
	readonly statement: TypeScriptModuleStatementAdapterProtocol;
	readonly module_import: TypeScriptModuleImportAdapterProtocol;
	readonly expression_construction: TypeScriptModuleExpressionConstructionAdapterProtocol;
	readonly expression_shape: TypeScriptModuleExpressionShapeAdapterProtocol;
	readonly callable_declaration: TypeScriptModuleCallableDeclarationAdapterProtocol;
	readonly declaration_structure: TypeScriptModuleDeclarationStructureAdapterProtocol;
	readonly member_declaration: TypeScriptModuleMemberDeclarationAdapterProtocol;
	readonly binding_analysis: TypeScriptBindingAnalysisAdapterProtocol;
	readonly syntax: TypeScriptModuleSyntaxAdapterProtocol;
	readonly type_syntax: TypeScriptTypeSyntaxClassifierAdapterProtocol;
	readonly module_analysis: TypeScriptModuleAnalysisAdapterProtocol;
};

export type TypeScriptAstExpressionAdapterDependencies = {
	readonly typescript: TypeScriptModuleAdapterDependencies;
	readonly shape: TypeScriptAstExpressionShapeAdapterProtocol;
	readonly wrappers: TypeScriptAstExpressionWrapperAdapterProtocol;
	readonly literals: TypeScriptAstExpressionLiteralAdapterProtocol;
};

export type TypeScriptAstDeclarationAdapterDependencies = {
	readonly callables: TypeScriptAstCallableDeclarationAdapterProtocol;
	readonly members: TypeScriptAstMemberDeclarationAdapterProtocol;
	readonly named: TypeScriptAstNamedDeclarationAdapterProtocol;
};

export type TypeScriptAstStatementAdapterDependencies = {
	readonly loops: TypeScriptAstLoopStatementAdapterProtocol;
	readonly control: TypeScriptAstControlStatementAdapterProtocol;
};
