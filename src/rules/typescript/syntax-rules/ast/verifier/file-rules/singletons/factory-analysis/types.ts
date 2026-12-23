import type { CallableExpressionVisitor } from "src/analysis_types";
import type {
	FactoryObjectSourcesContract,
	TypeScriptFactoryArraySourcesContract,
	TypeScriptFactoryObjectBindingSourcesContract,
	TypeScriptFactoryObjectPropertySourceQuery,
} from "src/contracts/protocols/lint_runtime_protocols";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstCallableDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _object property value visit inputs_. **/
export type ObjectPropertyVisitRequest = {
	property: ts.ObjectLiteralElementLike;
	property_name: string;
	visitor: CallableExpressionVisitor;
};

/** Responsibilities: _factory binding source match_. **/
export type FactoryBindingSource = { readonly matched: boolean; readonly source: string };

/** Responsibilities: _spread property value traversal inputs_. **/
export type SpreadPropertyVisitRequest = {
	property: ts.SpreadAssignment;
	property_name: string;
	visitor: CallableExpressionVisitor;
};

/** Responsibilities: _direct object property source inputs_. **/
export type DirectPropertySourceRequest = {
	property: ts.ObjectLiteralElementLike;
	property_name: string;
};

/** Responsibilities: _object property source candidate inputs_. **/
export type PropertySourceCandidateRequest = {
	property: ts.ObjectLiteralElementLike;
	query: TypeScriptFactoryObjectPropertySourceQuery;
};

/** Responsibilities: _array source candidate context_. **/
export type TypeScriptFactoryArraySourceCandidateOptions = {
	readonly element: ts.Node;
	readonly value: ts.Expression;
	readonly name: string;
	readonly expression_names: ExpressionNamesContract;
	readonly object_sources: FactoryObjectSourcesContract;
	readonly object_bindings: TypeScriptFactoryObjectBindingSourcesContract;
	readonly array_sources: TypeScriptFactoryArraySourcesContract;
	readonly typescript: TypeScriptModuleAdapterDependencies;
};

/** Responsibilities: _array binding value context_. **/
export type BindingValueContext = {
	readonly element: ts.BindingElement;
	readonly value: ts.Expression;
};

/** Responsibilities: _array binding source context_. **/
export type BindingSourceContext = {
	readonly element: ts.BindingElement;
	readonly value: ts.Expression;
	readonly source: ts.Expression;
};

/** Responsibilities: _object binding context_. **/
export type ObjectBindingContext = {
	readonly initializer: ts.ObjectLiteralExpression;
	readonly element: ts.BindingElement;
};

/** Responsibilities: _object binding property context_. **/
export type ObjectPropertyContext = {
	readonly property_name: string;
	readonly element: ts.BindingElement;
};

/** Responsibilities: _nested property context_. **/
export type NestedPropertyContext = {
	readonly property_name: string;
	readonly object_binding: ts.ObjectBindingPattern;
};

/** Responsibilities: _nested object property lookup_. **/
export type NestedObjectPropertyRequest = {
	readonly property: ts.ObjectLiteralElementLike;
	readonly context: NestedPropertyContext;
};

/** Responsibilities: _spread property traversal context_. **/
export type SpreadPropertyContext = {
	readonly property_name: string;
	readonly spread_binding: ts.ObjectBindingPattern;
};

/** Responsibilities: _factory property lookup AST dependencies_. **/
export type TypeScriptFactoryExpressionAdapterDependencies = {
	readonly shape: TypeScriptAstExpressionShapeAdapterProtocol;
};

/** Responsibilities: _factory callable adapter dependencies_. **/
export type TypeScriptFactoryDeclarationAdapterDependencies = {
	readonly callables: TypeScriptAstCallableDeclarationAdapterProtocol;
};

/** Responsibilities: _factory property lookup AST dependencies_. **/
export type TypeScriptFactoryAstAdapterDependencies = {
	readonly expressions: TypeScriptFactoryExpressionAdapterDependencies;
	readonly declarations: TypeScriptFactoryDeclarationAdapterDependencies;
};

/** Responsibilities: _factory object property lookup options_. **/
export type TypeScriptFactoryObjectPropertyLookupOptions = {
	readonly initializer: ts.ObjectLiteralExpression;
	readonly property_name: string;
	readonly object_sources: Map<string, ts.ObjectLiteralExpression>;
	readonly expression_names: ExpressionNamesContract;
	readonly collected_expressions: Map<string, ts.FunctionLikeDeclarationBase>;
	readonly ast_adapters: TypeScriptFactoryAstAdapterDependencies;
};
