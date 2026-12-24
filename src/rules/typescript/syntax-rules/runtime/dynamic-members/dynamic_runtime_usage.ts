import type { ASTSourceRuleContract } from "src/ast_verifier_protocols";
import type { TypeScriptStaticExpressionScopeIndexContract } from "src/parser/analysis/protocols";
import { DYNAMIC_RUNTIME_USAGE } from "src/parser/internals/constants";
import type { TypeScriptStringKeyNameCollectionContract } from "src/parser/typescript-aliases/protocols";
import { TypeScriptStringKeyNameCollection } from "src/parser/typescript-aliases/type_script_string_key_name_collection";
import { DynamicRuntimeMembers } from "src/rules/typescript/syntax-rules/runtime/dynamic-members/dynamic_runtime_members";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type {
	DynamicRuntimeMembersContract,
	DynamicRuntimeUsageContract,
	DynamicRuntimeUsageRequest,
} from "src/runtime_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type { TypeScriptNodeVerificationRequest } from "src/typescript_analysis_types";
import type { TypeScriptObjectAliasDeclarationIndexContract } from "src/typescript_runtime_protocols";
import ts from "typescript";

/** Responsibilities: _dynamic runtime access detection_, _diagnostic candidate reporting_. **/
export class DynamicRuntimeUsage implements DynamicRuntimeUsageContract, ASTSourceRuleContract {
	private readonly _string_key_cache: WeakMap<ts.SourceFile, TypeScriptStringKeyNameCollectionContract>;
	private readonly _member_usage: DynamicRuntimeMembersContract;
	private readonly _global_name_pattern: RegExp;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;

	/** Responsibilities: _activation marker detection_. **/
	private matches_markers(source: string): boolean {
		if (this._global_name_pattern.test(source)) {
			return true;
		}
		return source.includes("string") && source.includes("[");
	}

	/** Responsibilities: _Unicode sequence translation_. **/
	private decode_escapes(escaped_text: string): string {
		return escaped_text.replace(
			/\\u(?:([0-9a-f]{4})|\{([0-9a-f]+)\})/giu,
			(escaped_sequence, fixed_hex, braced_hex) => {
				const code_point = Number.parseInt(fixed_hex ?? braced_hex ?? "", 16);
				if (code_point > 0x7f) {
					return escaped_sequence;
				}
				return String.fromCharCode(code_point);
			},
		);
	}

	/** Responsibilities: _string key binding names_. **/
	private string_key_names(source_file: ts.SourceFile): TypeScriptStringKeyNameCollectionContract {
		const cached_names = this._string_key_cache.get(source_file);
		if (cached_names !== undefined) {
			return cached_names;
		}
		const collection = new TypeScriptStringKeyNameCollection(this._ast_adapters);
		collection.collect(source_file);
		this._string_key_cache.set(source_file, collection);
		return collection;
	}

	/** Responsibilities: _invoked element access_. **/
	private invoked_element_access(element_access: ts.ElementAccessExpression): boolean {
		const parent = element_access.parent;
		if (this._expression_shape.is_call_expression(parent)) {
			return parent.expression === element_access;
		}
		if (this._expression_shape.is_new_expression(parent)) {
			return parent.expression === element_access;
		}
		return false;
	}

	/** Responsibilities: _string key access detection_. **/
	private uses_string_key(request: DynamicRuntimeUsageRequest): boolean {
		const { node, source_file } = request;
		if (!this._expression_shape.is_element_access(node)) {
			return false;
		}
		if (this.invoked_element_access(node)) {
			return false;
		}
		if (this.invocation_receiver(node.expression)) {
			return false;
		}
		const key = node.argumentExpression;
		if (key === undefined || !this._expression_shape.is_identifier(key)) {
			return false;
		}
		return this.string_key_names(source_file).contains(key);
	}

	/** Responsibilities: _invocation receiver classification_. **/
	private invocation_receiver(expression: ts.Expression): boolean {
		if (this._expression_shape.is_call_expression(expression)) {
			return true;
		}
		return this._expression_shape.is_new_expression(expression);
	}

	/** Responsibilities: _runtime usage composition_. **/
	public constructor(
		declaration_index: TypeScriptObjectAliasDeclarationIndexContract,
		expression_names: ExpressionNamesContract,
		scope_index: TypeScriptStaticExpressionScopeIndexContract,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._ast_adapters = ast_adapters;
		this._expression_shape = ast_adapters.expressions.shape;
		this._global_name_pattern = /\b(?:Reflect|Proxy|Object)\b/;
		this._string_key_cache = new WeakMap<ts.SourceFile, TypeScriptStringKeyNameCollectionContract>();
		this._member_usage = new DynamicRuntimeMembers(declaration_index, expression_names, scope_index, ast_adapters);
	}

	/** Responsibilities: _dynamic runtime usage identification_. **/
	public dynamic(request: DynamicRuntimeUsageRequest): boolean {
		const { node } = request;
		if (node.kind === ts.SyntaxKind.ElementAccessExpression && this.uses_string_key(request)) {
			return true;
		}
		return this._member_usage.matches(node);
	}

	/** Responsibilities: _dynamic runtime source activation_. **/
	public active_for(source_code: string): boolean {
		if (this.matches_markers(source_code)) {
			return true;
		}
		if (!source_code.includes("\\u")) {
			return false;
		}
		return this.matches_markers(this.decode_escapes(source_code));
	}

	/** Responsibilities: _dynamic runtime candidate rules_. **/
	public verify(request: TypeScriptNodeVerificationRequest): void {
		if (
			this.dynamic({
				node: request.node,
				source_file: request.context.state().source.source_file,
			})
		) {
			request.context.for_node(request.node).append_rule(DYNAMIC_RUNTIME_USAGE);
		}
	}
}
