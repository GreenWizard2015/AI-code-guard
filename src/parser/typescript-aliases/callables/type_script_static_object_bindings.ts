import type { StaticExpressionArrayContract } from "src/analysis_protocols";
import type { TypeScriptStaticObjectValuesContract } from "src/parser/types";
import type { StaticExpressionArray } from "src/parser/typescript-aliases/callables/static-array/static_expression_array";
import { TypeScriptStaticArraySources } from "src/parser/typescript-aliases/callables/static-array/type_script_static_array_sources";
import { TypeScriptStaticArrayValues } from "src/parser/typescript-aliases/callables/static-array/type_script_static_array_values";
import { TypeScriptStaticObjectSources } from "src/parser/typescript-aliases/callables/static-expression/type_script_static_object_sources";
import { TypeScriptStaticObjectProperties } from "src/parser/typescript-aliases/callables/type_script_static_object_properties";
import type {
	StaticObjectBindingContext,
	StaticObjectBindingQuery,
	StaticObjectDeclarationQuery,
} from "src/parser/typescript-aliases/protocols";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type { CallableSpreadValueAppender } from "src/runtime_types";
import type { StaticExpressionValuesContract } from "src/shared_services_protocols";
import type { TypeScriptAstObjectLiteralFactoryAdapterProtocol } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstExpressionAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type { TypeScriptStaticObjectBindingsOptions } from "src/parser/typescript-aliases/callables/types";
import type { TypeScriptExpressionAliasesContract } from "src/typescript_runtime_protocols";
import type {
	TypeScriptObjectAliasDeclarationIndexContract,
	TypeScriptStaticObjectArgumentsContract,
	TypeScriptStaticObjectBindingsContract,
} from "src/typescript_runtime_protocols";
import ts from "typescript";

/** Responsibilities: _object alias state_, _array alias state_. **/
export class TypeScriptStaticObjectBindings
	implements TypeScriptStaticObjectBindingsContract, TypeScriptStaticObjectArgumentsContract
{
	private readonly _declaration_index: TypeScriptObjectAliasDeclarationIndexContract;
	private readonly _expression_aliases: TypeScriptExpressionAliasesContract;
	private readonly _array_sources: Map<string, StaticExpressionArrayContract>;
	private readonly _numeric_sources: Map<string, number>;
	private readonly _expression_names: ExpressionNamesContract;
	private readonly _object_values: TypeScriptStaticObjectValuesContract;
	private readonly _static_expression_values: StaticExpressionValuesContract;
	private readonly _object_literals: TypeScriptAstObjectLiteralFactoryAdapterProtocol;
	private readonly _array_collector: TypeScriptStaticArraySources;
	private readonly _array_values: TypeScriptStaticArrayValues;
	private readonly _source_collector: TypeScriptStaticObjectSources;
	private readonly _expression_adapters: TypeScriptAstExpressionAdapterDependencies;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;

	/** Responsibilities: _named declarations_. **/
	private append_named_declaration(query: StaticObjectDeclarationQuery): boolean {
		const { context, node } = query;
		if (node.initializer === undefined) {
			return false;
		}
		const array_changed = this._array_collector.append_source(node);
		const object_changed = this.append_object_alias(context, node.name.getText(), node.initializer);
		if (object_changed) {
			return true;
		}
		return array_changed;
	}

	/** Responsibilities: _destructured declarations_. **/
	private append_destructured_declaration(query: StaticObjectDeclarationQuery): boolean {
		const { context, node } = query;
		if (node.initializer === undefined) {
			return false;
		}
		const properties = new TypeScriptStaticObjectProperties(
			{
				context,
				expression_names: this._expression_names,
				expression_aliases: this._expression_aliases,
				value_resolver: this._object_values,
				static_values: this._static_expression_values,
				object_literals: this._object_literals,
				expression_adapters: this._expression_adapters,
			},
		);
		const binding: StaticObjectBindingQuery = { binding: node.name, initializer: node.initializer };
		return properties.append_binding(binding);
	}

	/** Responsibilities: _register object initializers_, _reuse object aliases_. **/
	private append_object_alias(context: StaticObjectBindingContext, name: string, initializer: ts.Expression): boolean {
		if (this._source_collector.append_source(context.objects, name, initializer)) {
			return true;
		}
		const current = this._expression_aliases.unwrapped(initializer);
		if (!this._expression_shape.is_identifier(current)) {
			return false;
		}
		const object = context.objects.get(current.text);
		if (object !== undefined && !context.objects.has(name)) {
			context.objects.set(name, object);
			return true;
		}
		return false;
	}

	/** Responsibilities: _alias collector dependencies_. **/
	public constructor(options: TypeScriptStaticObjectBindingsOptions) {
		this._declaration_index = options.declaration_index;
		this._expression_aliases = options.expression_aliases;
		this._array_sources = new Map<string, StaticExpressionArray>();
		this._numeric_sources = new Map<string, number>();
		this._expression_names = options.expression_names;
		this._object_values = options.object_values;
		this._static_expression_values = options.static_expression_values;
		this._object_literals = options.object_literals;
		this._expression_adapters = options.expression_adapters;
		this._expression_shape = options.expression_adapters.shape;
		this._array_collector = new TypeScriptStaticArraySources(
			this._array_sources,
			this._numeric_sources,
			this._expression_names,
			options.declaration_index,
			this._expression_adapters,
		);
		this._array_values = new TypeScriptStaticArrayValues(
			this._array_sources,
			this._numeric_sources,
			this._expression_names,
			options.declaration_index,
			this._expression_adapters,
		);
		this._source_collector = new TypeScriptStaticObjectSources(
			{
				arguments_source: this,
				declaration_index: options.declaration_index,
				expression_names: options.expression_names,
				expression_aliases: options.expression_aliases,
				static_values: options.static_expression_values,
				object_literals: this._object_literals,
				expression_adapters: this._expression_adapters,
			},
		);
	}

	/** Responsibilities: _array source assignments_. **/
	public append_assignment(node: ts.BinaryExpression): boolean {
		if (node.operatorToken.kind !== ts.SyntaxKind.EqualsToken) {
			return false;
		}
		if (!this._expression_shape.is_identifier(node.left)) {
			return false;
		}
		return this._array_collector.append_assignment(node.left.text, node.right);
	}

	/** Responsibilities: _static spread expansion_. **/
	public append_spread(element: ts.SpreadElement, append_value: CallableSpreadValueAppender): boolean {
		const values: ts.Expression[] = [];
		this._array_values.sequence(element.expression).append_to(values);
		let found = false;
		for (const value of values) {
			if (append_value(value)) {
				found = true;
			}
		}
		return found;
	}

	/** Responsibilities: _declaration alias collection_. **/
	public append(
		values: Map<string, string>,
		objects: Map<string, ts.ObjectLiteralExpression>,
		node: ts.VariableDeclaration,
	): boolean {
		const context: StaticObjectBindingContext = {
			values,
			objects,
			arguments_source: this,
			declaration_index: this._declaration_index,
		};
		const query: StaticObjectDeclarationQuery = { context, node };
		if (node.name.kind === ts.SyntaxKind.Identifier) {
			return this.append_named_declaration(query);
		}
		return this.append_destructured_declaration(query);
	}
}
