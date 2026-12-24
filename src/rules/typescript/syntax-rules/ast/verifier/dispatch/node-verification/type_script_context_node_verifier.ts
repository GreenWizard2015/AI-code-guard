import type { ProxyRulesContract } from "src/analysis_protocols";
import type { ASTSourceRuleContract } from "src/ast_verifier_protocols";
import { ADAPTER_PROTOCOL_SUFFIX, PYTHON_RESOLVED_STATUS } from "src/constants";
import { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";
import { RULE_IDS } from "src/linting/constants";
import { RuleParameters } from "src/rule_parameters";
import { TypeScriptModuleApiCallAnalysis } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/node-verification/type_script_module_api_call_analysis";
import type { RuleContextNodeRequest } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/node-verification/types";
import type { ModuleApiCallQuery, ProxyCallableQuery, ProxyNodeQuery } from "src/rules/typescript_syntax_types";
import type {
	TypeScriptAstAdapterDependencies,
	TypeScriptModuleAdapterDependencies,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstCallableDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import { RuleParameterName } from "src/types";
import type { TypeScriptNodeVerificationRequest } from "src/typescript_analysis_types";
import ts from "typescript";

/** Responsibilities: _context-scoped syntax rules_, _proxy diagnostics_. **/
export class TypeScriptContextNodeVerifier implements ASTSourceRuleContract {
	private readonly _proxy_rules: ProxyRulesContract;
	private readonly _module_api_calls: TypeScriptModuleApiCallAnalysis;
	private readonly _adapter_file_cache: WeakMap<ts.SourceFile, boolean>;
	private readonly _callables: TypeScriptAstCallableDeclarationAdapterProtocol;
	private readonly _shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _adapter protocol implementation detection_. **/
	private class_declares_protocol(class_node: ts.ClassLikeDeclaration, class_source: ts.SourceFile): boolean {
		for (const clause of class_node.heritageClauses ?? []) {
			if (clause.token !== ts.SyntaxKind.ImplementsKeyword) {
				continue;
			}
			for (const implemented_type of clause.types) {
				if (implemented_type.expression.getText(class_source).endsWith(ADAPTER_PROTOCOL_SUFFIX)) {
					return true;
				}
			}
		}
		return false;
	}

	/** Responsibilities: _nested adapter implementation search_. **/
	private subtree_has_protocol(subtree_node: ts.Node, source: ts.SourceFile): boolean {
		const class_has_protocol = this._typescript.declaration_structure.class_like(subtree_node).visit(
			(class_declaration) => this.class_declares_protocol(class_declaration, source),
			() => false,
		);
		if (class_has_protocol) {
			return true;
		}
		let found = false;
		subtree_node.forEachChild((child) => {
			if (!found) {
				found = this.subtree_has_protocol(child, source);
			}
		});
		return found;
	}

	/** Responsibilities: _adapter implementation lookup_. **/
	private adapter_file(adapter_source: ts.SourceFile): boolean {
		const cached = this._adapter_file_cache.get(adapter_source);
		if (cached !== undefined) {
			return cached;
		}
		const found = this.subtree_has_protocol(adapter_source, adapter_source);
		this._adapter_file_cache.set(adapter_source, found);
		return found;
	}

	/** Responsibilities: _module API call diagnosis_. **/
	private module_api_call(query: ModuleApiCallQuery): void {
		const json_adapter = new NodeRuntimeAdapter();
		const { node, context } = query;
		if (context.state().source.test_file) {
			return;
		}
		if (this.adapter_file(node.getSourceFile())) {
			return;
		}
		const module = this._module_api_calls.module_name(node);
		if (module.kind === PYTHON_RESOLVED_STATUS) {
			context
				.for_node(node)
				.append_parameterized_rule(
					RULE_IDS.module_api_adapter_protocol,
					new RuleParameters(new Map([[RuleParameterName.Module, json_adapter.encode(module.module_name)]])),
				);
		}
	}

	/** Responsibilities: _ambient API reference diagnosis_. **/
	private global_api_reference(query: RuleContextNodeRequest<ts.Identifier>): void {
		const json_adapter = new NodeRuntimeAdapter();
		const { node, context } = query;
		if (context.state().source.test_file) {
			return;
		}
		if (this.adapter_file(node.getSourceFile())) {
			return;
		}
		const module = this._module_api_calls.ambient_api_resolution(node);
		if (module.kind === PYTHON_RESOLVED_STATUS) {
			context
				.for_node(node)
				.append_parameterized_rule(
					RULE_IDS.module_api_adapter_protocol,
					new RuleParameters(new Map([[RuleParameterName.Module, json_adapter.encode(module.module_name)]])),
				);
		}
	}

	/** Responsibilities: _proxy callable diagnosis_. **/
	private append_proxy(query: ProxyCallableQuery): void {
		const { node, context, rule_id } = query;
		context.state().analysis.stage_timer.measure(`rule.${rule_id}`, () => {
			if (context.state().source.test_file) {
				return;
			}
			if (this.adapter_file(node.getSourceFile())) {
				return;
			}
			let is_proxy: boolean;
			if (rule_id === RULE_IDS.proxy_callable) {
				is_proxy = this._proxy_rules.proxy_callable(node);
			} else {
				is_proxy = this._proxy_rules.proxy_lambda(node);
			}
			if (is_proxy) {
				context.for_node(node).append_rule(rule_id);
			}
		});
	}

	/** Responsibilities: _proxy rule dispatch_. **/
	private proxy_rule(query: ProxyNodeQuery): void {
		const { node, context } = query;
		if (this._callables.is_function_declaration(node)) {
			this.append_proxy({ node, context, rule_id: RULE_IDS.proxy_callable });
			return;
		}
		if (this._callables.is_method_declaration(node)) {
			this.append_proxy({ node, context, rule_id: RULE_IDS.proxy_callable });
			return;
		}
		if (this._callables.is_arrow_function(node)) {
			this.append_proxy({ node, context, rule_id: RULE_IDS.proxy_lambda });
			return;
		}
		if (this._callables.is_function_expression(node)) {
			this.append_proxy({ node, context, rule_id: RULE_IDS.proxy_lambda });
		}
	}

	/** Responsibilities: _context verifier dependencies_. **/
	public constructor(proxy_rules: ProxyRulesContract, ast_adapters: TypeScriptAstAdapterDependencies) {
		this._typescript = ast_adapters.typescript;
		this._proxy_rules = proxy_rules;
		this._adapter_file_cache = new WeakMap();
		this._module_api_calls = new TypeScriptModuleApiCallAnalysis(ast_adapters);
		this._callables = ast_adapters.declarations.callables;
		this._shape = ast_adapters.expressions.shape;
	}

	/** Responsibilities: _context verifier source activation_. **/
	public active_for(source_code: string): boolean {
		return source_code.length > 0;
	}

	/** Responsibilities: _context node rule evaluation_. **/
	public verify(request: TypeScriptNodeVerificationRequest): void {
		const { node, context } = request;
		if (node.kind === ts.SyntaxKind.TupleType) {
			context
				.state()
				.analysis.stage_timer.measure(`rule.${RULE_IDS.tuple_type}`, () =>
					context.for_node(node).append_rule(RULE_IDS.tuple_type),
				);
			return;
		}
		if (this._shape.is_call_expression(node)) {
			this.module_api_call({ node, context });
			return;
		}
		if (this._shape.is_identifier(node)) {
			this.global_api_reference({ node, context });
		}
		this.proxy_rule({ node, context });
	}
}
