import {
	MOCK_FACTORY_FRAMEWORK_NAMES,
	OBJECT_ASSIGN_METHOD_NAME,
	OBJECT_DEFINE_PROPERTY_METHOD_NAME,
	OBJECT_PATCH_OWNER_NAME,
	PATCH_DESCRIPTOR_KEYS,
	PATCH_DESCRIPTOR_OWNERS,
	PATCH_METHODS,
	REFLECT_PATCH_OWNER_NAME,
	REFLECT_SET_METHOD_NAME,
} from "src/rules/typescript/syntax-rules/runtime/runtime-patching/constants";
import { RuntimePatchCallableAliases } from "src/rules/typescript/syntax-rules/runtime/runtime-patching/runtime_patch_callable_aliases";
import { RuntimePatchConstructorFieldAnalysis } from "src/rules/typescript/syntax-rules/runtime/runtime-patching/runtime_patch_constructor_field_analysis";
import { RuntimePatchFrameworkAliases } from "src/rules/typescript/syntax-rules/runtime/runtime-patching/runtime_patch_framework_aliases";
import { RuntimePatchMethodAliases } from "src/rules/typescript/syntax-rules/runtime/runtime-patching/runtime_patch_method_aliases";
import type {
	RuntimePatchAliasIndexContract,
	RuntimePatchAliasIndexOptions,
	RuntimePatchCallableAliasesContract,
	RuntimePatchFrameworkAliasIndex,
	RuntimePatchMethodAliasesContract,
} from "src/rules/typescript/syntax-rules/runtime/runtime-patching/types";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type { TypeScriptAstExpressionAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type { TypeScriptObjectAliasDeclarationIndexContract } from "src/typescript_runtime_protocols";
import ts from "typescript";

/** Responsibilities: _source patch alias state_, _patch operation classification_. **/
export class RuntimePatchAliasIndex implements RuntimePatchAliasIndexContract {
	private readonly _callable_aliases: RuntimePatchCallableAliasesContract;
	private readonly _method_aliases: RuntimePatchMethodAliasesContract;
	private readonly _framework_aliases: RuntimePatchFrameworkAliasIndex;
	private readonly _declaration_index: TypeScriptObjectAliasDeclarationIndexContract;
	private readonly _expression_names: ExpressionNamesContract;
	private readonly _expressions: TypeScriptAstExpressionAdapterDependencies;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _constructor_field_analysis: RuntimePatchConstructorFieldAnalysis;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _framework alias inventory_. **/
	private collect_framework_aliases(): void {
		const framework_names = new Set(MOCK_FACTORY_FRAMEWORK_NAMES);
		for (const framework of PATCH_METHODS.keys()) {
			framework_names.add(framework);
		}
		for (const framework of framework_names) {
			this._framework_aliases.set(
				framework,
				new RuntimePatchFrameworkAliases(framework, this._declaration_index, this._expression_names, this._expressions),
			);
		}
	}

	/** Responsibilities: _descriptor callable classification_. **/
	private descriptor_property(property: ts.ObjectLiteralElementLike): boolean {
		if (property.kind !== ts.SyntaxKind.PropertyAssignment) {
			return false;
		}
		return PATCH_DESCRIPTOR_KEYS.has(this.descriptor_key(property.name));
	}

	/** Responsibilities: _descriptor key normalization_. **/
	private descriptor_key(name: ts.PropertyName): string {
		return this._typescript.syntax.identifier(name).visit(
			(identifier) => identifier.text,
			() =>
				this._typescript.syntax.string_literal(name).visit(
					(literal) => literal.text,
					() =>
						this._typescript.syntax.computed_property_name(name).visit(
							(computed) =>
								this._typescript.syntax.string_literal(computed.expression).visit(
									(literal) => literal.text,
									() => "",
								),
							() => "",
						),
				),
		);
	}

	/** Responsibilities: _descriptor property lookup_. **/
	private define_property(descriptor_call: ts.CallExpression): boolean {
		if (!this._expression_shape.is_property_access(descriptor_call.expression)) {
			return false;
		}
		const descriptor = descriptor_call.arguments[2];
		if (descriptor === undefined) {
			return false;
		}
		if (!this._expression_shape.is_object_literal(descriptor)) {
			return false;
		}
		return descriptor.properties.some((property) => this.descriptor_property(property));
	}

	/** Responsibilities: _bulk replacement classification_. **/
	private object_assign(assignment_call: ts.CallExpression): boolean {
		for (const source of assignment_call.arguments.slice(1)) {
			if (!this._expression_shape.is_object_literal(source)) {
				continue;
			}
			if (source.properties.length > 0) {
				return true;
			}
		}
		return false;
	}

	/** Responsibilities: _Object mutation classification_. **/
	private object_patch(mutation_call: ts.CallExpression, method: string): boolean {
		if (method === OBJECT_ASSIGN_METHOD_NAME) {
			return this.object_assign(mutation_call);
		}
		if (method === OBJECT_DEFINE_PROPERTY_METHOD_NAME) {
			return this.define_property(mutation_call);
		}
		return false;
	}

	/** Responsibilities: _descriptor mutation classification_. **/
	private descriptor_patch(patch_call: ts.CallExpression): boolean {
		if (!this._expression_shape.is_property_access(patch_call.expression)) {
			return false;
		}
		if (!this._expression_shape.is_identifier(patch_call.expression.expression)) {
			return false;
		}
		const owner = patch_call.expression.expression.text;
		const method = patch_call.expression.name.text;
		return this.owner_patch(patch_call, owner, method);
	}

	/** Responsibilities: _descriptor mutation owner dispatch_. **/
	private owner_patch(patch_call: ts.CallExpression, owner: string, method: string): boolean {
		if (!PATCH_DESCRIPTOR_OWNERS.has(owner)) {
			return false;
		}
		if (owner === OBJECT_PATCH_OWNER_NAME) {
			return this.object_patch(patch_call, method);
		}
		if (owner !== REFLECT_PATCH_OWNER_NAME || method !== REFLECT_SET_METHOD_NAME) {
			return false;
		}
		return patch_call.arguments[2] !== undefined;
	}

	/** Responsibilities: _patch alias index initialization_. **/
	public constructor(options: RuntimePatchAliasIndexOptions) {
		this._declaration_index = options.declaration_index;
		this._expression_names = options.expression_names;
		this._expressions = options.expressions;
		this._expression_shape = options.ast_adapters.expressions.shape;
		this._typescript = options.ast_adapters.typescript;
		this._constructor_field_analysis = new RuntimePatchConstructorFieldAnalysis({
			ast_adapters: options.ast_adapters,
		});
		this._framework_aliases = new Map();
		this._callable_aliases = new RuntimePatchCallableAliases(
			options.source,
			this._framework_aliases,
			options.ast_adapters,
		);
		this._method_aliases = new RuntimePatchMethodAliases(options.source, this._framework_aliases, options.ast_adapters);
	}

	/** Responsibilities: _source alias collection_. **/
	public collect(): void {
		this.collect_framework_aliases();
		this._callable_aliases.collect();
		this._method_aliases.collect();
	}

	/** Responsibilities: _patch call classification_. **/
	public patch_call(api_call: ts.CallExpression): boolean {
		if (this._method_aliases.framework_patch(api_call)) {
			return true;
		}
		return this.descriptor_patch(api_call);
	}

	/** Responsibilities: _callable assignment classification_. **/
	public function_assignment(expression: ts.BinaryExpression): boolean {
		if (expression.operatorToken.kind !== ts.SyntaxKind.EqualsToken) {
			return false;
		}
		const property_target = expression.left.kind === ts.SyntaxKind.PropertyAccessExpression;
		const indexed_target = expression.left.kind === ts.SyntaxKind.ElementAccessExpression;
		if (!property_target && !indexed_target) {
			return false;
		}
		if (this._constructor_field_analysis.field_initialization(expression.left)) {
			return false;
		}
		return this._callable_aliases.callable_replacement(expression.right);
	}
}
