import type { ProxyRulesContract } from "src/analysis_protocols";
import { TypeScriptExpressionAliases } from "src/parser/type_script_expression_aliases";
import { PlatformApiDetector } from "src/platform_api_detector";
import { ProxyArgumentMapper } from "src/rules/typescript/syntax-rules/callables/proxies/proxy_argument_mapper";
import { ProxyFieldAccessorCandidate } from "src/rules/typescript/syntax-rules/callables/proxies/proxy_field_accessor_candidate";
import type { ExpressionNamesContract, ProxyCallContract } from "src/runtime_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstCallableDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import { TypeScriptMemberAliases } from "src/type_script_member_aliases";
import type {
	TypeScriptModuleExpressionConstructionAdapterProtocol,
	TypeScriptModuleExpressionShapeAdapterProtocol,
} from "src/type_script_module_match_adapter_protocols";
import type { ModuleNamespaceImportsContract, PlatformApiDetectionContract } from "src/typescript_analysis_protocols";
import type { TypeScriptExpressionAliasesContract } from "src/typescript_runtime_protocols";
import type { TypeScriptObjectAliasDeclarationIndexContract } from "src/typescript_runtime_protocols";
import type { TypeScriptMemberAliasesContract } from "src/typescript_runtime_protocols";
import ts from "typescript";

/** Responsibilities: _proxy callable classification_, _proxy lambda detection_. **/
export class ProxyRules implements ProxyRulesContract {
	private readonly _proxy_call: ProxyCallContract;
	private readonly _expression_aliases: TypeScriptExpressionAliasesContract;
	private readonly _this_aliases: TypeScriptMemberAliasesContract;
	private readonly _platform_api: PlatformApiDetectionContract;
	private readonly _callables: TypeScriptAstCallableDeclarationAdapterProtocol;
	private readonly _expressions: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _construction: TypeScriptModuleExpressionConstructionAdapterProtocol;
	private readonly _type_expression_shape: TypeScriptModuleExpressionShapeAdapterProtocol;
	private readonly _collection_mutations: ReadonlySet<string>;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;

	/** Responsibilities: _this-target classification_. **/
	private this_call(this_invocation: ts.Node): boolean {
		return this._construction.call_expression(this_invocation).visit(
			(call) => {
				const expression = this._expression_aliases.unwrapped(call.expression);
				if (this._expressions.is_property_access(expression)) {
					return expression.expression.kind === ts.SyntaxKind.ThisKeyword;
				}
				if (!this._expressions.is_identifier(expression)) {
					return false;
				}
				return this._this_aliases.member({ expression, node: this_invocation });
			},
			() => false,
		);
	}

	/** Responsibilities: _proxy lambda target_. **/
	private proxy_lambda_target(lambda_expression: ts.Node): boolean {
		const parent = lambda_expression.parent;
		return this._type_expression_shape.property_assignment(parent).visit(
			(property) => {
				if (property.initializer !== lambda_expression) {
					return false;
				}
				const calls = this._proxy_call.proxy_call(lambda_expression);
				for (const call of calls) {
					if (this.this_call(call)) {
						return true;
					}
				}
				return false;
			},
			() => false,
		);
	}

	/** Responsibilities: _proxy target eligibility_. **/
	private call_expression_supported(call_target: ts.Node): boolean {
		return this._construction.call_expression(call_target).visit(
			(call) => this._proxy_call.supports_target_expression(call.expression),
			() => false,
		);
	}

	/** Responsibilities: _proxy constructor expression support_. **/
	private constructed_expression_supported(construction_target: ts.Node): boolean {
		return this._construction.new_expression(construction_target).visit(
			(construction) => this._proxy_call.supports_target_expression(construction.expression),
			() => false,
		);
	}

	/** Responsibilities: _property proxy target eligibility_. **/
	private property_expression_supported(property_target: ts.Node): boolean {
		if (!this._expressions.is_property_access(property_target)) {
			return false;
		}
		return this._proxy_call.supports_target_expression(property_target);
	}

	/** Responsibilities: _proxy target eligibility_. **/
	private supported_proxy_target(target_candidate: ts.Node): boolean {
		if (this._platform_api.platform_call(target_candidate)) {
			return false;
		}
		if (this._platform_api.platform_adapter_call(target_candidate)) {
			return false;
		}
		if (this.call_expression_supported(target_candidate)) {
			return true;
		}
		if (this.constructed_expression_supported(target_candidate)) {
			return true;
		}
		return this.property_expression_supported(target_candidate);
	}

	/** Responsibilities: _owned collection mutation classification_. **/
	private mutates_instance_collection(expression: ts.Expression): boolean {
		if (!this._expressions.is_property_access(expression)) {
			return false;
		}
		const collection = expression.expression;
		if (!this._expressions.is_property_access(collection)) {
			return false;
		}
		return collection.expression.kind === ts.SyntaxKind.ThisKeyword;
	}

	/** Responsibilities: _owned collection mutation classification_. **/
	private owned_collection_mutation(collection_call: ts.Node): boolean {
		return this._construction.call_expression(collection_call).visit(
			(call) => {
				if (!this._expressions.is_property_access(call.expression)) {
					return false;
				}
				if (!this.mutates_instance_collection(call.expression)) {
					return false;
				}
				return this._collection_mutations.has(call.expression.name.text);
			},
			() => false,
		);
	}

	/** Responsibilities: _proxy call classification_. **/
	private proxy_call_candidate(callable_declaration: ts.Node, call: ts.Node): boolean {
		const accessor = new ProxyFieldAccessorCandidate(callable_declaration, call, this._ast_adapters);
		if (accessor.implements_contract()) {
			if (accessor.returns_this_property()) {
				return true;
			}
		}
		if (this.owned_collection_mutation(call)) {
			return false;
		}
		if (!this.supported_proxy_target(call)) {
			return false;
		}
		const argument_mapping = new ProxyArgumentMapper(callable_declaration, call, this._ast_adapters);
		const parameters = argument_mapping.parameter_names();
		return argument_mapping.matching_arguments(parameters);
	}

	/** Responsibilities: _proxy rule dependency initialization_. **/
	public constructor(
		proxy_call: ProxyCallContract,
		declaration_index: TypeScriptObjectAliasDeclarationIndexContract,
		expression_names: ExpressionNamesContract,
		module_namespace_imports: ModuleNamespaceImportsContract,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._collection_mutations = new Set([
			"add",
			"clear",
			"delete",
			"fill",
			"pop",
			"push",
			"reverse",
			"set",
			"shift",
			"sort",
			"splice",
			"unshift",
		]);
		this._ast_adapters = ast_adapters;
		this._callables = ast_adapters.declarations.callables;
		this._expressions = ast_adapters.expressions.shape;
		this._construction = ast_adapters.typescript.expression_construction;
		this._type_expression_shape = ast_adapters.typescript.expression_shape;
		this._expression_aliases = new TypeScriptExpressionAliases(
			"",
			declaration_index,
			expression_names,
			ast_adapters.expressions,
		);
		this._this_aliases = new TypeScriptMemberAliases(
			"this",
			() => "",
			declaration_index,
			expression_names,
			ast_adapters.expressions,
		);
		this._platform_api = new PlatformApiDetector({
			module_namespace_imports,
			expression_shape: ast_adapters.expressions.shape,
			typescript: ast_adapters.typescript,
		});
		this._proxy_call = proxy_call;
	}

	/** Responsibilities: _callable declaration forwarding_. **/
	public proxy_callable(callable_declaration: ts.Node): boolean {
		const calls = this._proxy_call.proxy_call(callable_declaration);
		for (const call of calls) {
			return this.proxy_call_candidate(callable_declaration, call);
		}
		return false;
	}

	/** Responsibilities: _proxy lambda forwarding_. **/
	public proxy_lambda(lambda_declaration: ts.Node): boolean {
		const arrow_function = this._callables.is_arrow_function(lambda_declaration);
		const function_expression = this._callables.is_function_expression(lambda_declaration);
		if (!arrow_function && !function_expression) {
			return false;
		}
		if (!this.proxy_lambda_target(lambda_declaration)) {
			return false;
		}
		return this.proxy_callable(lambda_declaration);
	}
}
