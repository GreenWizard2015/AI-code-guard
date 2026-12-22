import { TypeScriptExpressionAliases } from "src/parser/type_script_expression_aliases";
import { TypeScriptObjectAliases } from "src/parser/typescript-aliases/type_script_object_aliases";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type { StaticExpressionValuesContract } from "src/shared_services_protocols";
import type {
	TypeScriptAstAdapterDependencies,
	TypeScriptModuleAdapterDependencies,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptAstCallableDeclarationAdapterProtocol,
	TypeScriptAstNamedDeclarationAdapterProtocol,
} from "src/type_script_ast_declaration_adapter_protocols";
import type {
	TypeScriptAstExpressionLiteralAdapterProtocol,
	TypeScriptAstExpressionShapeAdapterProtocol,
} from "src/type_script_ast_expression_adapter_protocols";
import type {
	TypeScriptExpressionAliasesContract,
	TypeScriptObjectAliasDeclarationIndexContract,
	TypeScriptObjectAliasesContract,
} from "src/typescript_runtime_protocols";
import type ts from "typescript";

/** Responsibilities: _console alias state_, _scope-specific alias lookup_. **/
export class ConsoleAliasIndex {
	private readonly _expression_aliases: TypeScriptExpressionAliasesContract;
	private readonly _static_expression_values: StaticExpressionValuesContract;
	private readonly _aliases_by_scope: Map<ts.Node, TypeScriptObjectAliasesContract>;
	private readonly _declaration_index: TypeScriptObjectAliasDeclarationIndexContract;
	private readonly _expression_names: ExpressionNamesContract;
	private readonly _callables: TypeScriptAstCallableDeclarationAdapterProtocol;
	private readonly _named_declarations: TypeScriptAstNamedDeclarationAdapterProtocol;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _expression_literals: TypeScriptAstExpressionLiteralAdapterProtocol;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _alias scope selection_. **/
	private scope_key(scoped_expression: ts.Node): ts.Node {
		let current = scoped_expression;
		while (!this._named_declarations.is_source_file(current)) {
			if (this._callables.is_function_like(current)) {
				return current;
			}
			current = current.parent;
		}
		return current;
	}

	/** Responsibilities: _enclosing callable scopes_. **/
	private scope_nodes(descendant: ts.Node): ts.Node[] {
		const scopes: ts.Node[] = [];
		let current = descendant;
		while (!this._named_declarations.is_source_file(current)) {
			if (this._callables.is_function_like(current)) {
				scopes.push(current);
			}
			current = current.parent;
		}
		scopes.push(current);
		return scopes.reverse();
	}

	/** Responsibilities: _scope alias index lookup_. **/
	private object_aliases(alias_source: ts.Node): TypeScriptObjectAliasesContract {
		const key = this.scope_key(alias_source);
		const cached = this._aliases_by_scope.get(key);
		if (cached !== undefined) {
			return cached;
		}
		const aliases = new TypeScriptObjectAliases(
			this._declaration_index,
			this._expression_names,
			this._expression_shape,
			this._typescript,
		);
		for (const scope of this.scope_nodes(alias_source)) {
			aliases.collect(scope);
		}
		this._aliases_by_scope.set(key, aliases);
		return aliases;
	}

	/** Responsibilities: _literal member name resolution_. **/
	private literal_member_name(key: ts.Expression): string {
		const unwrapped_key = this._expression_aliases.unwrapped(key);
		if (this._expression_literals.is_string_literal(unwrapped_key)) {
			return unwrapped_key.text;
		}
		const template = this._expression_literals.static_template({ node: unwrapped_key });
		return template.map(
			(node) => node.text,
			() => "",
		);
	}

	/** Responsibilities: _console computed alias lookup_. **/
	private console_element(expression: ts.ElementAccessExpression, source: ts.Node): boolean {
		const key = expression.argumentExpression;
		if (key === undefined) {
			return false;
		}
		const property_name = this._static_expression_values.value(key, source);
		const aliases = this.object_aliases(source).property_values({ expression: expression.expression, property_name });
		return aliases.some((value) => this.console_expression(value, source));
	}

	/** Responsibilities: _console alias index initialization_. **/
	public constructor(
		declaration_index: TypeScriptObjectAliasDeclarationIndexContract,
		static_expression_values: StaticExpressionValuesContract,
		expression_names: ExpressionNamesContract,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._expression_aliases = new TypeScriptExpressionAliases(
			"",
			declaration_index,
			expression_names,
			ast_adapters.expressions,
		);
		this._static_expression_values = static_expression_values;
		this._expression_names = expression_names;
		this._aliases_by_scope = new Map<ts.Node, TypeScriptObjectAliasesContract>();
		this._declaration_index = declaration_index;
		this._callables = ast_adapters.declarations.callables;
		this._named_declarations = ast_adapters.declarations.named;
		this._expression_shape = ast_adapters.expressions.shape;
		this._expression_literals = ast_adapters.expressions.literals;
		this._typescript = ast_adapters.typescript;
	}

	/** Responsibilities: _static mock member resolution_. **/
	public member_name(member_expression: ts.Expression, lookup_site: ts.Node): string {
		if (this._expression_shape.is_property_access(member_expression)) {
			return member_expression.name.text;
		}
		if (!this._expression_shape.is_element_access(member_expression)) {
			return "";
		}
		const key = member_expression.argumentExpression;
		if (key === undefined) {
			return "";
		}
		const literal_name = this.literal_member_name(key);
		if (literal_name.length > 0) {
			return literal_name;
		}
		return this._static_expression_values.value(key, lookup_site);
	}

	/** Responsibilities: _console expression resolution_. **/
	public console_expression(receiver_expression: ts.Expression, lookup_source: ts.Node): boolean {
		if (this._expression_shape.is_identifier(receiver_expression)) {
			return receiver_expression.text === "console";
		}
		if (this._expression_shape.is_property_access(receiver_expression)) {
			const aliases = this.object_aliases(lookup_source).property_values({
				expression: receiver_expression.expression,
				property_name: receiver_expression.name.text,
			});
			return aliases.some((value) => this.console_expression(value, lookup_source));
		}
		if (this._expression_shape.is_element_access(receiver_expression)) {
			return this.console_element(receiver_expression, lookup_source);
		}
		return false;
	}
}
