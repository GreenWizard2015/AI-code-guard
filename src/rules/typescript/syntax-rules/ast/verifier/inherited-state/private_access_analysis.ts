import type {
	PrivateAccessAnalysisContract,
	PrivateAccessAnalysisOptions,
	PrivateAccessCandidate,
} from "src/contracts/types/type_script_rule_group_types";
import { RULE_IDS } from "src/linting/constants";
import { DiagnosticRule } from "src/model/diagnostic_rule";
import { TypeScriptReferenceQueryKind } from "src/model/types";
import type { TypeScriptAstNodeObserverRegistryConstructorContract } from "src/parser/analysis/protocols";
import type {
	TypeScriptAstCallableDeclarationAdapterProtocol,
	TypeScriptAstNamedDeclarationAdapterProtocol,
} from "src/type_script_ast_declaration_adapter_protocols";
import { PrivateMemberIndex } from "src/rules/typescript/syntax-rules/ast/verifier/inherited-state/private_member_index";
import { PrivateAccessReferenceSetup } from "src/rules/typescript/syntax-rules/ast/verifier/inherited-state/private_access_reference_setup";
import type { RuleContract } from "src/reporting_protocols";
import type { ViolationContract } from "src/reporting_protocols";
import type { PrivateMemberKeysContract } from "src/shared_services_protocols";
import type { TypeScriptReferenceContextContract } from "src/typescript_runtime_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import ts from "typescript";

/** Responsibilities: _private access indexing_, _cross-owner reporting_, _reference context configuration_. **/
export class PrivateAccessAnalysis implements PrivateAccessAnalysisContract {
	private readonly _member_keys: PrivateMemberKeysContract;
	private readonly _member_index: PrivateMemberIndex;
	private readonly _accesses: ts.AccessExpression[];
	private readonly _rule: RuleContract;
	private readonly _reference_setup: PrivateAccessReferenceSetup;
	private readonly _shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _named_declarations: TypeScriptAstNamedDeclarationAdapterProtocol;
	private readonly _callables: TypeScriptAstCallableDeclarationAdapterProtocol;

	/** Responsibilities: _private access name resolution_. **/
	private access_name(access: ts.AccessExpression): string {
		if (this._shape.is_property_access(access)) {
			return access.name.text;
		}
		if (this._shape.is_element_access(access)) {
			return this._member_keys.access_key(access);
		}
		return "";
	}

	/** Responsibilities: _class owner resolution_. **/
	private owner(node: ts.Node): string {
		let current = node.parent;
		while (current !== undefined && !this._named_declarations.is_source_file(current)) {
			if (this._callables.is_class_like(current)) {
				const name = current.name;
				if (name === undefined) {
					return "";
				}
				return name.text;
			}
			current = current.parent;
		}
		return "";
	}

	/** Responsibilities: _external private access reporting_. **/
	private append_access(
		violations: ViolationContract[],
		file: string,
		context: TypeScriptReferenceContextContract,
		candidate: PrivateAccessCandidate,
	): void {
		const { access, current_owner, name } = candidate;
		const resolution = context.resolve_reference({
			kind: TypeScriptReferenceQueryKind.MethodReference,
			expression: access,
			owner: current_owner,
		});
		const target_owner = resolution.owner();
		if (!this._member_index.external_access(name, target_owner, current_owner)) {
			return;
		}
		const line = access.getSourceFile().getLineAndCharacterOfPosition(access.getStart()).line + 1;
		violations.push(this._rule.violation(file, line));
	}

	/** Responsibilities: _matching private access selection_. **/
	private matching_accesses(): PrivateAccessCandidate[] {
		const candidates: PrivateAccessCandidate[] = [];
		for (const access of this._accesses) {
			const name = this.access_name(access);
			if (!this._member_index.names().has(name)) {
				continue;
			}
			const current_owner = this.owner(access);
			if (current_owner !== "" && this._member_index.owner(name) === current_owner) {
				continue;
			}
			candidates.push({ access, current_owner, name });
		}
		return candidates;
	}

	/** Responsibilities: _analysis dependencies_. **/
	public constructor(
		options: PrivateAccessAnalysisOptions,
		member_keys: PrivateMemberKeysContract,
		registry_constructor: TypeScriptAstNodeObserverRegistryConstructorContract,
	) {
		this._member_keys = member_keys;
		this._member_index = new PrivateMemberIndex(options.source_file, options.ast_adapters);
		this._reference_setup = new PrivateAccessReferenceSetup(options, registry_constructor);
		this._shape = options.ast_adapters.expressions.shape;
		this._named_declarations = options.ast_adapters.declarations.named;
		this._callables = options.ast_adapters.declarations.callables;
		this._accesses = [];
		this._rule = new DiagnosticRule(RULE_IDS.private_member);
	}

	/** Responsibilities: _private access node collection_. **/
	public append_node(node: ts.Node): void {
		this._member_index.append_class(node);
		if (
			this._shape.is_property_access(node) ||
			this._shape.is_element_access(node)
		) {
			this._accesses.push(node);
		}
	}

	/** Responsibilities: _private access reporting_. **/
	public append_private_access(violations: ViolationContract[], file: string): void {
		if (!this._member_index.contains_members()) {
			return;
		}
		const candidates = this.matching_accesses();
		if (candidates.length === 0) {
			return;
		}
		const source_resolver = this._reference_setup.source_resolver();
		const context = this._reference_setup.reference_context(source_resolver);
		for (const candidate of candidates) {
			this.append_access(violations, file, context, candidate);
		}
	}
}
