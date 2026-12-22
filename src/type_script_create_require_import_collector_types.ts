import type { LoaderBindings } from "src/worker_types";
import type ts from "typescript";

/** Responsibilities: _createRequire specifier lookup_. **/
export interface CreateRequireSpecifierContract {
	specifier(syntax_node: ts.Node): string;
	builtin_specifier(node: ts.Node): string;
	collect(): string[];
	collect_scope(scope: ts.Node): string[];
}

export type FactoryCreatedLoaderQuery = {
	readonly initializer: ts.Expression;
	readonly bindings: LoaderBindings;
};

export type FactoryCallQuery = {
	readonly call: ts.CallExpression;
	readonly bindings: LoaderBindings;
};

/** Responsibilities: _process call traversal context_. **/
export type ProcessCallTraversalContext = {
	readonly node: ts.Node;
	readonly query: HelperCallSearchQuery;
	readonly classifier: CallableProcessArgumentClassifier;
};

export type ProcessParameterQuery = {
	readonly call: ts.CallExpression;
	readonly name: string;
};

export type ParameterNameQuery = {
	readonly binding_name: ts.BindingName;
	readonly expected_name: string;
};

export type ParameterPathQuery = {
	readonly binding_name: ts.BindingName;
	readonly expected_name: string;
	readonly path: string[];
};

export type ProcessParameterScopeQuery = {
	readonly scope: ts.SignatureDeclaration;
	readonly name: string;
};

export type HelperProcessQuery = {
	readonly name: string;
	readonly parameter_index: number;
	readonly parameter: ts.BindingName;
	readonly parameter_name: string;
};

export type HelperCallSearchQuery = {
	readonly helper_request: HelperProcessQuery;
	readonly helper_names: ReadonlySet<string>;
};

export type HelperCallProcessSearchRequest = {
	readonly helper_request: HelperProcessQuery;
	readonly classifier: CallableProcessArgumentClassifier;
};

export type HelperProcessArgumentQuery = {
	readonly argument: ts.Expression;
	readonly parameter: ts.BindingName;
	readonly parameter_name: string;
	readonly call: ts.CallExpression;
};

export type CallableProcessArgumentClassifier = (query: HelperProcessArgumentQuery) => boolean;

export type HelperCallNameQuery = {
	readonly expression: ts.Expression;
	readonly names: ReadonlySet<string>;
};

export type ProcessShadowQuery = {
	readonly call: ts.CallExpression;
};

export type ProcessReceiverQuery = {
	readonly expression: ts.Expression;
	readonly call: ts.CallExpression;
	readonly visited: ReadonlySet<string>;
};

export type CallableProcessReceiver = (query: ProcessReceiverQuery) => boolean;

export type ProcessIdentifierQuery = {
	readonly call: ts.CallExpression;
	readonly expression: ts.Identifier;
	readonly visited: ReadonlySet<string>;
};

export type ProcessPropertyQuery = {
	readonly call: ts.CallExpression;
	readonly expression: ts.PropertyAccessExpression;
	readonly visited: ReadonlySet<string>;
};

export type ProcessElementQuery = {
	readonly call: ts.CallExpression;
	readonly expression: ts.ElementAccessExpression;
	readonly visited: ReadonlySet<string>;
};

export type ProcessElementPropertyQuery = {
	readonly call: ts.CallExpression;
	readonly expression: ts.ElementAccessExpression;
	readonly visited: ReadonlySet<string>;
	readonly index_expression: ts.Expression;
};

export type VariableInitializerQuery = {
	readonly name: string;
	readonly location: ts.Node;
};

export type ScopeInitializerQuery = {
	readonly scope: ts.Node;
	readonly name: string;
};

export type StatementInitializerQuery = {
	readonly statement: ts.Statement;
	readonly name: string;
};

export type ObjectPropertyQuery = {
	readonly expression: ts.Expression;
	readonly property_name: string;
	readonly call: ts.CallExpression;
	readonly visited: ReadonlySet<string>;
};

export type IdentifierPropertyQuery = {
	readonly expression: ts.Identifier;
	readonly property_name: string;
	readonly call: ts.CallExpression;
	readonly visited: ReadonlySet<string>;
};

export type AccessPropertyQuery = {
	readonly expression: ts.PropertyAccessExpression;
	readonly property_name: string;
	readonly call: ts.CallExpression;
	readonly visited: ReadonlySet<string>;
};

export type IndexedPropertyQuery = {
	readonly expression: ts.ElementAccessExpression;
	readonly property_name: string;
	readonly call: ts.CallExpression;
	readonly visited: ReadonlySet<string>;
};

export type ObjectLiteralPropertyQuery = {
	readonly expression: ts.ObjectLiteralExpression;
	readonly property_name: string;
};

export type ArrayElementQuery = {
	readonly expression: ts.Expression;
	readonly index: number;
	readonly call: ts.CallExpression;
};

export type GlobalProcessObjectQuery = {
	readonly expression: ts.Expression;
};

/** Responsibilities: _direct builtin method call identity_. **/
export type DirectBuiltinCallQuery = {
	readonly expression: ts.Expression;
	readonly call: ts.CallExpression;
};

export type ChainedBuiltinCallQuery = {
	readonly call: ts.CallExpression;
	readonly expression: ts.PropertyAccessExpression;
};

export type ChainedBuiltinArgumentsQuery = {
	readonly call: ts.CallExpression;
	readonly method_name: string;
};

export type BuiltinArgumentQuery = {
	readonly arguments_list: readonly ts.Expression[];
};
