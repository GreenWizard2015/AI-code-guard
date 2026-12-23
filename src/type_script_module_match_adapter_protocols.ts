import type ts from "typescript";

/** Responsibilities: _AST child callbacks_. **/
export type CallableTypeScriptAstChildVisitor = (child: ts.Node) => void;

/** Responsibilities: _AST match callbacks_. **/
export type CallableTypeScriptMatchHandler<Value, Result> = (value: Value) => Result;

/** Responsibilities: _AST unmatched callbacks_. **/
export type CallableTypeScriptUnmatchedHandler<Result> = () => Result;

/** Responsibilities: _AST match state_. **/
export interface TypeScriptModuleMatchResultAdapterProtocol<Value> {
	visit<Result>(
		matched: CallableTypeScriptMatchHandler<Value, Result>,
		unmatched: CallableTypeScriptUnmatchedHandler<Result>,
	): Result;
}

/** Responsibilities: _TypeScript module traversal operations_. **/
export interface TypeScriptModuleTraversalAdapterProtocol {
	modifier_target(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.HasModifiers>;
	modifiers(node: ts.HasModifiers): readonly ts.Modifier[];
	for_each_child(node: ts.Node, visit: CallableTypeScriptAstChildVisitor): void;
}

/** Responsibilities: _TypeScript expression construction checks_. **/
export interface TypeScriptModuleExpressionConstructionAdapterProtocol {
	array_literal_expression(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.ArrayLiteralExpression>;
	as_expression(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.AsExpression>;
	arrow_function(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.ArrowFunction>;
	binary_expression(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.BinaryExpression>;
	call_expression(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.CallExpression>;
	conditional_expression(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.ConditionalExpression>;
	element_access_expression(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.ElementAccessExpression>;
	expression(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.Expression>;
	new_expression(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.NewExpression>;
	spread_element(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.SpreadElement>;
	satisfies_expression(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.SatisfiesExpression>;
}

/** Responsibilities: _TypeScript expression shape checks_. **/
export interface TypeScriptModuleExpressionShapeAdapterProtocol {
	expression_statement(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.ExpressionStatement>;
	non_null_expression(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.NonNullExpression>;
	object_literal_expression(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.ObjectLiteralExpression>;
	parenthesized_expression(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.ParenthesizedExpression>;
	property_access_expression(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.PropertyAccessExpression>;
	property_assignment(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.PropertyAssignment>;
	shorthand_property_assignment(
		node: ts.Node,
	): TypeScriptModuleMatchResultAdapterProtocol<ts.ShorthandPropertyAssignment>;
	spread_assignment(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.SpreadAssignment>;
	type_assertion_expression(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.TypeAssertion>;
	type_of_expression(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.TypeOfExpression>;
}

/** Responsibilities: _TypeScript declaration structure checks_. **/
export interface TypeScriptModuleDeclarationStructureAdapterProtocol {
	array_binding_pattern(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.ArrayBindingPattern>;
	index_signature_declaration(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.IndexSignatureDeclaration>;
	type_operator_node(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.TypeOperatorNode>;
	mapped_type_node(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.MappedTypeNode>;
	object_binding_pattern(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.ObjectBindingPattern>;
	binding_element(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.BindingElement>;
	class_declaration(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.ClassDeclaration>;
	class_expression(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.ClassExpression>;
	class_like(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.ClassLikeDeclaration>;
	module_declaration(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.ModuleDeclaration>;
	interface_declaration(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.InterfaceDeclaration>;
	constructor_declaration(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.ConstructorDeclaration>;
	enum_declaration(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.EnumDeclaration>;
	export_assignment(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.ExportAssignment>;
	export_declaration(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.ExportDeclaration>;
}

/** Responsibilities: _TypeScript callable declaration checks_. **/
export interface TypeScriptModuleCallableDeclarationAdapterProtocol {
	call_signature_declaration(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.CallSignatureDeclaration>;
	function_declaration(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.FunctionDeclaration>;
	function_expression(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.FunctionExpression>;
	function_like(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.SignatureDeclaration>;
	function_type_node(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.FunctionTypeNode>;
	getter_declaration(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.GetAccessorDeclaration>;
	interface_declaration(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.InterfaceDeclaration>;
	method_declaration(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.MethodDeclaration>;
	method_signature(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.MethodSignature>;
	parameter(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.ParameterDeclaration>;
	setter_declaration(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.SetAccessorDeclaration>;
}

/** Responsibilities: _TypeScript member declaration checks_. **/
export interface TypeScriptModuleMemberDeclarationAdapterProtocol {
	property_declaration(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.PropertyDeclaration>;
	property_signature(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.PropertySignature>;
	type_alias_declaration(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.TypeAliasDeclaration>;
	variable_declaration(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.VariableDeclaration>;
	variable_declaration_list(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.VariableDeclarationList>;
	variable_statement(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.VariableStatement>;
}

/** Responsibilities: _TypeScript statement checks_. **/
export interface TypeScriptModuleStatementAdapterProtocol {
	block(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.Block>;
	case_clause(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.CaseClause>;
	catch_clause(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.CatchClause>;
	default_clause(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.DefaultClause>;
	post_condition_loop(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.DoStatement>;
	for_statement(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.ForStatement>;
	if_statement(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.IfStatement>;
	continue_statement(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.ContinueStatement>;
	iteration_statement(
		node: ts.Node,
		include_labeled: boolean,
	): TypeScriptModuleMatchResultAdapterProtocol<ts.IterationStatement>;
	module_block(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.ModuleBlock>;
	return_statement(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.ReturnStatement>;
	switch_statement(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.SwitchStatement>;
	try_statement(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.TryStatement>;
	while_statement(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.WhileStatement>;
}

/** Responsibilities: _TypeScript module import checks_. **/
export interface TypeScriptModuleImportAdapterProtocol {
	external_module_reference(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.ExternalModuleReference>;
	import_declaration(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.ImportDeclaration>;
	import_equals_declaration(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.ImportEqualsDeclaration>;
	named_imports(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.NamedImports>;
	named_exports(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.NamedExports>;
	namespace_import(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.NamespaceImport>;
}


/** Responsibilities: _TypeScript type classification_, _type syntax adapter_. **/
export interface TypeScriptTypeSyntaxClassifierAdapterProtocol {
	literal_type_node(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.LiteralTypeNode>;
	parenthesized_type_node(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.ParenthesizedTypeNode>;
	type_literal_node(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.TypeLiteralNode>;
	intersection_type_node(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.IntersectionTypeNode>;
	type_reference_node(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.TypeReferenceNode>;
	array_type_node(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.ArrayTypeNode>;
	type_query_node(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.TypeQueryNode>;
	union_type_node(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.UnionTypeNode>;
}

/** Responsibilities: _TypeScript syntax checks_. **/
export interface TypeScriptModuleSyntaxAdapterProtocol extends TypeScriptTypeSyntaxClassifierAdapterProtocol {
	computed_property_name(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.ComputedPropertyName>;
	big_int_literal(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.BigIntLiteral>;
	identifier(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.Identifier>;
	expression_type_arguments(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.ExpressionWithTypeArguments>;
	plain_template_literal(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.NoSubstitutionTemplateLiteral>;
	omitted_expression(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.OmittedExpression>;
	numeric_literal(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.NumericLiteral>;
	qualified_name(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.QualifiedName>;
	source_file(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.SourceFile>;
	string_literal(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.StringLiteral>;
	string_literal_like(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.StringLiteralLike>;
	template_expression(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.TemplateExpression>;
	template_span(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.TemplateSpan>;
	tagged_template_expression(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.TaggedTemplateExpression>;
	await_expression(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.AwaitExpression>;
	void_expression(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.VoidExpression>;
	prefix_unary_expression(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.PrefixUnaryExpression>;
	postfix_unary_expression(node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.PostfixUnaryExpression>;
}
