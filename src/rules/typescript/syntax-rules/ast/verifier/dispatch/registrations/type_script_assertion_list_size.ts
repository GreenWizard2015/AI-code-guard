import type { ASTSourceRuleContract } from "src/ast_verifier_protocols";
import { JEST_SHAPES } from "src/constants";
import { RULE_IDS } from "src/linting/constants";
import type {
	TypeScriptAstAdapterDependencies,
	TypeScriptModuleAdapterDependencies,
	TypeScriptSourceTokenScannerAdapterProtocol,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptNodeVerificationRequest } from "src/typescript_analysis_types";
import ts from "typescript";

/** Responsibilities: _assertion array size policy_, _Jest matcher names_. **/
export class TypeScriptAssertionListSize implements ASTSourceRuleContract {
	private readonly _matchers: ReadonlySet<string>;
	private readonly _assertion_calls: WeakMap<ts.Node, boolean>;
	private readonly _typescript_adapters: TypeScriptModuleAdapterDependencies;
	private readonly _source_token_scanner: TypeScriptSourceTokenScannerAdapterProtocol;

	/** Responsibilities: _assertion call recognition_. **/
	private assertion_call(call_expression: ts.Node): boolean {
		const cached = this._assertion_calls.get(call_expression);
		if (cached !== undefined) {
			return cached;
		}
		const is_assertion = this._typescript_adapters.expression_construction.call_expression(call_expression).visit(
			(call) =>
				this._typescript_adapters.syntax.identifier(call.expression).visit(
					(identifier) => identifier.text === "assert",
					() =>
						this._typescript_adapters.expression_shape.property_access_expression(call.expression).visit(
							(property) => {
								const method = property.name.text;
								return this._matchers.has(method) || method.startsWith("to") || method.startsWith("assert");
							},
							() => false,
						),
				),
			() => false,
		);
		this._assertion_calls.set(call_expression, is_assertion);
		return is_assertion;
	}

	/** Responsibilities: _assertion ancestor lookup_. **/
	private inside_assertion(candidate: ts.Node): boolean {
		let current: ts.Node | undefined = candidate.parent;
		while (current !== undefined) {
			if (this.assertion_call(current)) {
				return true;
			}
			current = current.parent;
		}
		return false;
	}

	/** Responsibilities: _qualifying assertion arrays_. **/
	private reportable_list(array_literal: ts.Node, request: TypeScriptNodeVerificationRequest): boolean {
		return this._typescript_adapters.expression_construction.array_literal_expression(array_literal).visit(
			(array) => {
				if (array.elements.length <= 2) {
					return false;
				}
				const hardcoded_items = array.elements.filter((element) =>
					this._typescript_adapters.expression_construction.spread_element(element).visit(
						() => false,
						() => true,
					),
				).length;
				if (hardcoded_items <= 2 || !request.context.state().source.test_file) {
					return false;
				}
				return this.inside_assertion(array);
			},
			() => false,
		);
	}

	/** Responsibilities: _matcher name classification_. **/
	private matcher_name(token_value: string): boolean {
		const configured_matcher = this._matchers.has(token_value);
		const conventional_matcher = token_value.startsWith("to");
		const assertion_matcher = token_value.startsWith("assert");
		return configured_matcher || conventional_matcher || assertion_matcher;
	}

	/** Responsibilities: _matcher token recognition_. **/
	private matcher_token(token_value: string, previous_kind: ts.SyntaxKind): boolean {
		if (token_value === "expect" || token_value === "assert") {
			return true;
		}
		const property_call = previous_kind === ts.SyntaxKind.DotToken || previous_kind === ts.SyntaxKind.QuestionDotToken;
		if (!property_call) {
			return false;
		}
		return this.matcher_name(token_value);
	}

	/** Responsibilities: _assertion call scan_. **/
	private scanner_has_assertion(source_code: string): boolean {
		const tokens = this._source_token_scanner.expression_tokens(source_code);
		return tokens.some((token, index) => {
			const next_token = tokens[index + 1];
			if (token.kind !== ts.SyntaxKind.Identifier) {
				return false;
			}
			if (next_token === undefined || next_token.kind !== ts.SyntaxKind.OpenParenToken) {
				return false;
			}
			const previous_token = tokens[index - 1];
			let previous_kind = ts.SyntaxKind.Unknown;
			if (previous_token !== undefined) {
				previous_kind = previous_token.kind;
			}
			return this.matcher_token(token.value, previous_kind);
		});
	}

	/** Responsibilities: _assertion matcher configuration_. **/
	public constructor(ast_adapters: TypeScriptAstAdapterDependencies) {
		this._assertion_calls = new WeakMap<ts.Node, boolean>();
		this._typescript_adapters = ast_adapters.typescript;
		this._source_token_scanner = ast_adapters.source_inspection.source_text_scanner;
		this._matchers = new Set([
			...JEST_SHAPES,
			"toContainEqual",
			"toHaveBeenCalledWith",
			"toHaveBeenLastCalledWith",
			"toHaveBeenNthCalledWith",
			"deepEqual",
			"deepStrictEqual",
		]);
	}

	/** Responsibilities: _assertion source activation_. **/
	public active_for(source_code: string): boolean {
		if (source_code.includes("expect") || source_code.includes("assert")) {
			return true;
		}
		const possible_matcher =
			/(?:\.|\?\.)\s*(?:to|assert)|deep(?:Strict)?Equal|\\u(?:[0-9a-fA-F]{4}|\{[0-9a-fA-F]+\})/.test(source_code);
		if (!possible_matcher) {
			return false;
		}
		return this.scanner_has_assertion(source_code);
	}

	/** Responsibilities: _assertion size violations_. **/
	public verify(request: TypeScriptNodeVerificationRequest): void {
		const node = request.node;
		if (!this.reportable_list(node, request)) {
			return;
		}
		request.context.for_node(node).append_rule(RULE_IDS.assertion_list_size);
	}
}
