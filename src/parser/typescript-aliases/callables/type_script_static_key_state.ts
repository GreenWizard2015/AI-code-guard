import type { StaticExpressionArrayContract } from "src/analysis_protocols";
import type { StaticKeyCollectionState } from "src/model_types";
import { TypeScriptStaticObjectValues } from "src/parser/type_script_static_object_values";
import { TypeScriptStaticArrayBindingValues } from "src/parser/typescript-aliases/callables/static-array/type_script_static_array_binding_values";
import { TypeScriptStaticArraySources } from "src/parser/typescript-aliases/callables/static-array/type_script_static_array_sources";
import { TypeScriptStaticArrayValues } from "src/parser/typescript-aliases/callables/static-array/type_script_static_array_values";
import { TypeScriptStaticObjectBindings } from "src/parser/typescript-aliases/callables/type_script_static_object_bindings";
import type { TypeScriptStaticKeyStateOptions } from "src/parser/typescript-aliases/callables/types";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type { StaticExpressionValuesContract } from "src/shared_services_protocols";
import type { TypeScriptAstObjectLiteralFactoryAdapterProtocol } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstExpressionAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptModuleMemberDeclarationAdapterProtocol } from "src/type_script_module_match_adapter_protocols";
import type {
	TypeScriptExpressionAliasesContract,
	TypeScriptObjectAliasDeclarationIndexContract,
	TypeScriptStaticObjectBindingsContract,
} from "src/typescript_runtime_protocols";
import ts from "typescript";

/** Responsibilities: _scope static key values_, _scope object bindings_. **/
export class TypeScriptStaticKeyState {
	private readonly _expression_aliases: TypeScriptExpressionAliasesContract;
	private readonly _expression_names: ExpressionNamesContract;
	private readonly _declaration_index: TypeScriptObjectAliasDeclarationIndexContract;
	private readonly _static_expression_values: StaticExpressionValuesContract;
	private readonly _object_literals: TypeScriptAstObjectLiteralFactoryAdapterProtocol;
	private readonly _expression_adapters: TypeScriptAstExpressionAdapterDependencies;
	private readonly _member_declarations: TypeScriptModuleMemberDeclarationAdapterProtocol;
	private readonly _values_by_name: Map<string, string>;
	private readonly _objects_by_name: Map<string, ts.ObjectLiteralExpression>;
	private readonly _arrays_by_name: Map<string, StaticExpressionArrayContract>;
	private readonly _numeric_sources: Map<string, number>;
	private readonly _array_sources: TypeScriptStaticArraySources;
	private readonly _array_values: TypeScriptStaticArrayValues;
	private readonly _function_like_kinds: Set<ts.SyntaxKind>;
	private readonly _static_key_kinds: Set<ts.SyntaxKind>;
	private readonly _scope: ts.Node;
	private readonly _object_bindings: TypeScriptStaticObjectBindingsContract;

	/** Responsibilities: _static key value extension_. **/
	private append_value(values: Map<string, string>, name: string, initializer: ts.Expression): boolean {
		const current = this._expression_aliases.unwrapped(initializer);
		let value = "";
		if (this._static_key_kinds.has(current.kind)) {
			value = this._expression_names.static_property_name(current);
		} else if (this._expression_adapters.shape.is_identifier(current)) {
			const resolved_value = values.get(current.text);
			if (resolved_value !== undefined) {
				value = resolved_value;
			}
		}
		if (value.length === 0 || values.has(name)) {
			return false;
		}
		values.set(name, value);
		return true;
	}

	/** Responsibilities: _static key array declaration_. **/
	private append_array_declaration(node: ts.VariableDeclaration): boolean {
		if (this._array_sources.append_source(node)) {
			return true;
		}
		if (node.name.kind !== ts.SyntaxKind.ArrayBindingPattern) {
			return false;
		}
		const binding_values = new TypeScriptStaticArrayBindingValues(
			this._values_by_name,
			this._array_sources,
			this._array_values,
			(values, name, initializer) => this.append_value(values, name, initializer),
		);
		return binding_values.append_binding(node);
	}

	/** Responsibilities: _static key assignment update_. **/
	private append_assignment(assignment: ts.BinaryExpression): boolean {
		let changed = this._object_bindings.append_assignment(assignment);
		const is_assignment = assignment.operatorToken.kind === ts.SyntaxKind.EqualsToken;
		if (is_assignment && this._expression_adapters.shape.is_identifier(assignment.left)) {
			const array_updated = this._array_sources.append_assignment(assignment.left.text, assignment.right);
			if (array_updated) {
				changed = true;
			}
		}
		if (is_assignment && this._expression_adapters.shape.is_identifier(assignment.left)) {
			changed = this.append_value(this._values_by_name, assignment.left.text, assignment.right) || changed;
		}
		return changed;
	}

	/** Responsibilities: _scope state collection_. **/
	private append_node(node: ts.Node): boolean {
		let changed = this.append_declaration(node);
		if (this._expression_adapters.shape.is_binary_expression(node)) {
			changed = this.append_assignment(node) || changed;
		}
		if (node !== this._scope && this._function_like_kinds.has(node.kind)) {
			return changed;
		}
		node.forEachChild((child) => {
			if (this.append_node(child)) {
				changed = true;
			}
		});
		return changed;
	}

	/** Responsibilities: _scope declaration state update_. **/
	private append_declaration(node: ts.Node): boolean {
		return this._member_declarations.variable_declaration(node).visit(
			(declaration) => {
				const initializer = declaration.initializer;
				if (initializer === undefined) {
					return false;
				}
				if (this._object_bindings.append(this._values_by_name, this._objects_by_name, declaration)) {
					return true;
				}
				if (this.append_array_declaration(declaration)) {
					return true;
				}
				if (!this._expression_adapters.shape.is_identifier(declaration.name)) {
					return false;
				}
				return this.append_value(this._values_by_name, declaration.name.text, initializer);
			},
			() => false,
		);
	}

	/** Responsibilities: _scope state initialization_. **/
	public constructor(options: TypeScriptStaticKeyStateOptions) {
		this._scope = options.scope;
		this._declaration_index = options.declaration_index;
		this._expression_aliases = options.expression_aliases;
		this._expression_names = options.expression_names;
		this._static_expression_values = options.static_expression_values;
		this._object_literals = options.object_literals;
		this._expression_adapters = options.expression_adapters;
		this._member_declarations = options.expression_adapters.typescript.member_declaration;
		this._values_by_name = new Map<string, string>();
		this._objects_by_name = new Map<string, ts.ObjectLiteralExpression>();
		this._arrays_by_name = new Map<string, StaticExpressionArrayContract>();
		this._numeric_sources = new Map<string, number>();
		this._array_sources = new TypeScriptStaticArraySources(
			this._arrays_by_name,
			this._numeric_sources,
			this._expression_names,
			this._declaration_index,
			this._expression_adapters,
		);
		this._array_values = new TypeScriptStaticArrayValues(
			this._arrays_by_name,
			this._numeric_sources,
			this._expression_names,
			this._declaration_index,
			this._expression_adapters,
		);
		this._function_like_kinds = new Set([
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
		this._static_key_kinds = new Set([
			ts.SyntaxKind.StringLiteral,
			ts.SyntaxKind.NoSubstitutionTemplateLiteral,
			ts.SyntaxKind.NumericLiteral,
		]);
		const object_values = new TypeScriptStaticObjectValues(
			this._values_by_name,
			this._objects_by_name,
			this._expression_names,
			this._expression_aliases,
			this._expression_adapters.shape,
		);
		this._object_bindings = new TypeScriptStaticObjectBindings({
			declaration_index: this._declaration_index,
			expression_names: this._expression_names,
			expression_aliases: this._expression_aliases,
			object_values,
			static_expression_values: this._static_expression_values,
			object_literals: this._object_literals,
			expression_adapters: this._expression_adapters,
		});
	}

	/** Responsibilities: _scope static key collection_. **/
	public collect(): StaticKeyCollectionState {
		let changed = true;
		while (changed) {
			changed = this.append_node(this._scope);
		}
		return { values: this._values_by_name, objects: this._objects_by_name };
	}

	/** Responsibilities: _scope static key values_. **/
	public values(): ReadonlyMap<string, string> {
		return this.collect().values;
	}
}
