import type { TypeScriptFactoryNestedObjectExpressionsContract } from "src/contracts/protocols/lint_runtime_protocols";
import { TypeScriptFactoryNestedObjectExpressionWalk } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/singletons/factory-analysis/type_script_factory_nested_object_expression_walk";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptFactoryArrayAliasesContract,
	TypeScriptFactoryObjectPropertiesContract,
} from "src/typescript_runtime_protocols";
import type ts from "typescript";

/** Responsibilities: _nested expression collection_, _spread property resolution_. **/
export class TypeScriptFactoryNestedObjectExpressions implements TypeScriptFactoryNestedObjectExpressionsContract {
	private readonly _object_sources: Map<string, ts.ObjectLiteralExpression>;
	private readonly _properties: TypeScriptFactoryObjectPropertiesContract;
	private readonly _array_aliases: TypeScriptFactoryArrayAliasesContract;
	private readonly _expression_names: ExpressionNamesContract;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;

	/** Responsibilities: _initialization nested object expressions_. **/
	public constructor(
		object_sources: Map<string, ts.ObjectLiteralExpression>,
		properties: TypeScriptFactoryObjectPropertiesContract,
		array_aliases: TypeScriptFactoryArrayAliasesContract,
		expression_names: ExpressionNamesContract,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._object_sources = object_sources;
		this._properties = properties;
		this._array_aliases = array_aliases;
		this._expression_names = expression_names;
		this._ast_adapters = ast_adapters;
	}

	/** Responsibilities: _nested object expression sources_. **/
	public expressions(
		initializer: ts.ObjectLiteralExpression,
		binding: ts.ObjectBindingPattern,
		name: string,
	): ReadonlyMap<string, ts.FunctionLikeDeclarationBase> {
		const expressions = new Map<string, ts.FunctionLikeDeclarationBase>();
		const walk = new TypeScriptFactoryNestedObjectExpressionWalk(
			{
				initializer,
				binding,
				name,
				expressions,
				object_sources: this._object_sources,
				properties: this._properties,
				array_aliases: this._array_aliases,
				ast_adapters: this._ast_adapters,
			},
			this._expression_names,
		);
		walk.expressions();
		return expressions;
	}

	/** Responsibilities: _nested expression collection_. **/
	public append(
		initializer: ts.ObjectLiteralExpression,
		binding: ts.ObjectBindingPattern,
		name: string,
		expressions: Map<string, ts.FunctionLikeDeclarationBase>,
	): void {
		const walk = new TypeScriptFactoryNestedObjectExpressionWalk(
			{
				initializer,
				binding,
				name,
				expressions,
				object_sources: this._object_sources,
				properties: this._properties,
				array_aliases: this._array_aliases,
				ast_adapters: this._ast_adapters,
			},
			this._expression_names,
		);
		walk.append();
	}
}
