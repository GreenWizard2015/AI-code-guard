import { TypeScriptExpressionAliases } from "src/parser/type_script_expression_aliases";
import type { CallableAccessReceiverOperation } from "src/parser/typescript-aliases/protocols";
import { TypeScriptObjectAliases } from "src/parser/typescript-aliases/type_script_object_aliases";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type {
	DynamicObjectMemberAliasesContract,
	DynamicObjectMemberNameQuery,
	DynamicObjectMemberQuery,
	DynamicObjectMemberValueQuery,
	DynamicObjectPropertyValuesQuery,
	DynamicObjectReceiverQuery,
} from "src/runtime_protocols";
import type {
	TypeScriptAstExpressionAdapterDependencies,
	TypeScriptModuleAdapterDependencies,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type {
	TypeScriptExpressionAliasesContract,
	TypeScriptObjectAliasDeclarationIndexContract,
	TypeScriptObjectAliasesContract,
	TypeScriptStaticArrayKeysContract,
} from "src/typescript_runtime_protocols";
import ts from "typescript";

/** Responsibilities: _object member value ownership_, _dynamic member alias resolution_. **/
export class DynamicObjectMemberAliases implements DynamicObjectMemberAliasesContract {
	private readonly _target_aliases: TypeScriptExpressionAliasesContract;
	private readonly _array_aliases: TypeScriptStaticArrayKeysContract;
	private readonly _expression_names: ExpressionNamesContract;
	private readonly _aliases_by_scope: Map<ts.Node, TypeScriptObjectAliasesContract>;
	private readonly _declaration_index: TypeScriptObjectAliasDeclarationIndexContract;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;
	private readonly _function_scope_kinds: ReadonlySet<ts.SyntaxKind>;

	/** Responsibilities: _member access receiver classification_. **/
	private access_receiver(expression: ts.Expression, operation: CallableAccessReceiverOperation): boolean {
		if (this._expression_shape.is_property_access(expression)) {
			return operation(expression.expression);
		}
		if (this._expression_shape.is_element_access(expression)) {
			return operation(expression.expression);
		}
		return false;
	}

	/** Responsibilities: _object member value classification_. **/
	private member_value(query: DynamicObjectMemberValueQuery): boolean {
		const { value, source, member_name } = query;
		return this.access_receiver(value, (receiver) => {
			if (!this._target_aliases.receiver({ expression: receiver, node: source })) {
				return false;
			}
			return this.member_name({ expression: value }) === member_name;
		});
	}

	/** Responsibilities: _object member alias classification_. **/
	private object_member(query: DynamicObjectMemberQuery): boolean {
		const { expression, source, member_name } = query;
		return this.access_receiver(expression, (receiver) => {
			const property_name = this.member_name({ expression });
			if (property_name === "") {
				return false;
			}
			const values = this.source_values({ expression: receiver, source, property_name });
			return values.some((value) => this.member_value({ value, source, member_name }));
		});
	}

	/** Responsibilities: _enclosing scope collection_. **/
	private scope_nodes(node: ts.Node): ts.Node[] {
		const scopes: ts.Node[] = [];
		let current = node;
		while (current.kind !== ts.SyntaxKind.SourceFile) {
			if (this._function_scope_kinds.has(current.kind)) {
				scopes.push(current);
			}
			current = current.parent;
		}
		scopes.push(current);
		return scopes.reverse();
	}

	/** Responsibilities: _scope alias cache_. **/
	private aliases_for_scope(owner: ts.Node, scopes: readonly ts.Node[]): TypeScriptObjectAliasesContract {
		const cached = this._aliases_by_scope.get(owner);
		if (cached !== undefined) {
			return cached;
		}
		const aliases = new TypeScriptObjectAliases(
			this._declaration_index,
			this._expression_names,
			this._expression_shape,
			this._typescript,
		);
		for (const scope of scopes) {
			aliases.collect(scope);
		}
		this._aliases_by_scope.set(owner, aliases);
		return aliases;
	}

	/** Responsibilities: _object alias source resolution_. **/
	private source_objects(node: ts.Node): TypeScriptObjectAliasesContract {
		const scopes = this.scope_nodes(node);
		const owner = scopes.at(-1) ?? node;
		return this.aliases_for_scope(owner, scopes);
	}

	/** Responsibilities: _object member source collection_. **/
	private source_values(query: DynamicObjectPropertyValuesQuery): readonly ts.Expression[] {
		const { expression, source, property_name } = query;
		const objects = this.source_objects(source);
		const values = objects.property_values({ expression, property_name });
		const array_values = this._array_aliases.expressions(query);
		if (array_values.length === 0) {
			return values;
		}
		const combined_values = [...values];
		for (const array_value of array_values) {
			for (const property_value of objects.property_values({ expression: array_value, property_name })) {
				combined_values.push(property_value);
			}
		}
		return combined_values;
	}

	/** Responsibilities: _dynamic source receiver resolution_. **/
	private source_receiver(query: DynamicObjectReceiverQuery): boolean {
		const { expression, source } = query;
		const property_name = this.member_name({ expression });
		if (property_name === "") {
			return false;
		}
		return this.access_receiver(expression, (receiver) => {
			for (const value of this.source_values({ expression: receiver, source, property_name })) {
				if (this._target_aliases.receiver({ expression: value, node: source })) {
					return true;
				}
			}
			return false;
		});
	}

	/** Responsibilities: _dynamic object alias initialization_. **/
	public constructor(
		target_name: string,
		array_aliases: TypeScriptStaticArrayKeysContract,
		declaration_index: TypeScriptObjectAliasDeclarationIndexContract,
		expression_names: ExpressionNamesContract,
		expression_adapters: TypeScriptAstExpressionAdapterDependencies,
	) {
		this._aliases_by_scope = new Map<ts.Node, TypeScriptObjectAliasesContract>();
		this._declaration_index = declaration_index;
		this._expression_names = expression_names;
		this._expression_shape = expression_adapters.shape;
		this._typescript = expression_adapters.typescript;
		this._target_aliases = new TypeScriptExpressionAliases(
			target_name,
			declaration_index,
			expression_names,
			expression_adapters,
		);
		this._array_aliases = array_aliases;
		this._function_scope_kinds = new Set<ts.SyntaxKind>([
			ts.SyntaxKind.MethodSignature,
			ts.SyntaxKind.CallSignature,
			ts.SyntaxKind.JSDocSignature,
			ts.SyntaxKind.ConstructSignature,
			ts.SyntaxKind.IndexSignature,
			ts.SyntaxKind.FunctionType,
			ts.SyntaxKind.JSDocFunctionType,
			ts.SyntaxKind.ConstructorType,
			ts.SyntaxKind.FunctionDeclaration,
			ts.SyntaxKind.MethodDeclaration,
			ts.SyntaxKind.Constructor,
			ts.SyntaxKind.GetAccessor,
			ts.SyntaxKind.SetAccessor,
			ts.SyntaxKind.FunctionExpression,
			ts.SyntaxKind.ArrowFunction,
		]);
	}

	/** Responsibilities: _object member name resolution_. **/
	public member_name(query: DynamicObjectMemberNameQuery): string {
		return this._target_aliases.member_name({ expression: query.expression });
	}

	/** Responsibilities: _object member target resolution_. **/
	public receiver(query: DynamicObjectReceiverQuery): boolean {
		const { expression, source } = query;
		let access_receiver_found = false;
		this.access_receiver(expression, () => {
			access_receiver_found = true;
			return true;
		});
		if (!access_receiver_found) {
			return false;
		}
		const array_values = this._array_aliases.expressions(query);
		if (array_values.some((value) => this._target_aliases.receiver({ expression: value, node: source }))) {
			return true;
		}
		return this.source_receiver(query);
	}

	/** Responsibilities: _object member alias resolution_. **/
	public member(query: DynamicObjectMemberQuery): boolean {
		const { expression, source, member_name } = query;
		let access_receiver_found = false;
		this.access_receiver(expression, () => {
			access_receiver_found = true;
			return true;
		});
		if (!access_receiver_found) {
			return false;
		}
		if (expression.kind === ts.SyntaxKind.ElementAccessExpression) {
			const array_values = this._array_aliases.expressions(query);
			if (array_values.some((value) => this.member_value({ value, source, member_name }))) {
				return true;
			}
		}
		return this.object_member(query);
	}
}
