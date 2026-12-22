import type { VariableAliasContext } from "src/typescript_analysis_protocols";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type {
	CallableExpressionUnwrapper,
	CallableMemberAliasAppender,
	CallableMemberValueAppender,
} from "src/runtime_types";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type { TypeScriptExpressionAliasesContract } from "src/typescript_runtime_protocols";
import type ts from "typescript";

/** Responsibilities: _member variable alias dependencies_. **/
export type TypeScriptMemberVariableAliasesDependencies = {
	readonly target_aliases: TypeScriptExpressionAliasesContract;
	readonly add_alias: CallableMemberAliasAppender;
	readonly append_value: CallableMemberValueAppender;
	readonly unwrap_expression: CallableExpressionUnwrapper;
	readonly expression_names: ExpressionNamesContract;
	readonly expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
};

/** Responsibilities: _destructured literal alias request_. **/
export type DestructuredLiteralAliasRequest = {
	readonly context: VariableAliasContext;
	readonly initializer: ts.Expression;
	readonly binding: ts.BindingPattern;
};

/** Responsibilities: _property access alias request_. **/
export type AccessAliasRequest = {
	readonly context: VariableAliasContext;
	readonly property_access: ts.PropertyAccessExpression;
};

/** Responsibilities: _member alias request_. **/
export type MemberAliasRequest = {
	readonly context: VariableAliasContext;
	readonly initializer: ts.Expression;
};

/** Responsibilities: _identifier literal alias request_. **/
export type IdentifierLiteralAliasRequest = {
	readonly context: VariableAliasContext;
	readonly initializer: ts.Expression;
	readonly declaration_name: ts.Identifier;
};
