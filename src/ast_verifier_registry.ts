import { ASTAncestorRelation } from "src/ast_verifier_protocols";
import type {
	ASTPredicateContract,
	ASTSourceRuleContract,
	ASTVerifierContract,
	ASTVerifierNodeRegistrationContract,
	ASTVerifierRegistryContract,
	ASTVerifierSourceCode,
} from "src/ast_verifier_protocols";
import { RULE_IDS } from "src/linting/constants";
import type { RuleContextContract } from "src/linting/types";
import { DiagnosticRule } from "src/model/diagnostic_rule";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { TypeScriptAstNodeObserverRegistryConstructorContract } from "src/parser/analysis/protocols";
import { ASTVerifier } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/ast_verifier";
import { ASTVerifierPath } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/ast_verifier_path";
import { ASTNodeKindPredicate } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/node-verification/ast_node_kind_predicate";
import { TypeScriptAstRuleRegistrations } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/type_script_ast_rule_registrations";
import type {
	TypeScriptAstAdapterDependencies,
	TypeScriptModuleAdapterDependencies,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import { TypeScriptMixedModuleRule } from "src/type_script_mixed_module_rule";
import ts from "typescript";

/** Responsibilities: _AST verifier registration_, _source activation_, _rule composition_. **/
export class ASTVerifierRegistry implements ASTVerifierRegistryContract {
	private readonly _rules: ASTSourceRuleContract[];
	private readonly _paths_by_rule: Map<ASTSourceRuleContract, ASTVerifierNodeRegistrationContract[]>;
	private readonly _signature_verifier_cache: Map<string, ASTVerifierContract>;
	private readonly _unfiltered_verifier_cache: Map<boolean, ASTVerifierContract>;
	private readonly _registry_constructor: TypeScriptAstNodeObserverRegistryConstructorContract;
	private readonly _registrations: TypeScriptAstRuleRegistrations;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _source active-rule selection_. **/
	private select_active_rules(source_code: ASTVerifierSourceCode, active_rules: ASTSourceRuleContract[]): string {
		let active_rule_signature = "";
		for (const rule of this._rules) {
			const active = rule.active_for(source_code);
			active_rule_signature += active ? "1" : "0";
			if (active) {
				active_rules.push(rule);
			}
		}
		return active_rule_signature;
	}

	/** Responsibilities: _active-rule verifier composition_. **/
	private compose_verifier(active_rules: readonly ASTSourceRuleContract[]): ASTVerifierContract {
		const node_dispatcher = new this._registry_constructor<RuleContextContract>();
		const verifier = new ASTVerifier(node_dispatcher, active_rules);
		for (const rule of active_rules) {
			const paths = this._paths_by_rule.get(rule);
			if (paths === undefined) {
				continue;
			}
			for (const path of paths) {
				verifier.register(path);
			}
		}
		return verifier;
	}

	/** Responsibilities: _source verifier cache reuse_. **/
	private filtered_verifier(signature: string, active_rules: readonly ASTSourceRuleContract[]): ASTVerifierContract {
		const cached = this._signature_verifier_cache.get(signature);
		if (cached !== undefined) {
			return cached;
		}
		const verifier = this.compose_verifier(active_rules);
		this._signature_verifier_cache.clear();
		this._signature_verifier_cache.set(signature, verifier);
		return verifier;
	}

	/** Responsibilities: _rule path index initialization_. **/
	public constructor(
		array_state_rules: ASTSourceRuleContract,
		registry_constructor: TypeScriptAstNodeObserverRegistryConstructorContract,
		ast_adapters: TypeScriptAstAdapterDependencies,
		path_adapter: NodePathAdapterProtocol,
	) {
		this._rules = [];
		this._paths_by_rule = new Map();
		this._signature_verifier_cache = new Map();
		this._unfiltered_verifier_cache = new Map();
		this._registry_constructor = registry_constructor;
		this._typescript = ast_adapters.typescript;
		this._registrations = new TypeScriptAstRuleRegistrations(
			this,
			this._registry_constructor,
			array_state_rules,
			ast_adapters,
			path_adapter,
		);
	}

	/** Responsibilities: _built-in AST rule registration_. **/
	public initialize(): void {
		this._rules.length = 0;
		this._paths_by_rule.clear();
		this._signature_verifier_cache.clear();
		this._unfiltered_verifier_cache.clear();
		this._registrations.register_core_rules();
		this._registrations.register_policy_rules();
	}

	/** Responsibilities: _ignored-source mixed-module registration_. **/
	public initialize_ignored_source(): void {
		this.initialize();
		const mixed_module_rule = new TypeScriptMixedModuleRule(
			new DiagnosticRule(RULE_IDS.mixed_module),
			this._typescript,
		);
		this.register(mixed_module_rule, [ts.SyntaxKind.SourceFile]);
	}

	/** Responsibilities: _source-specific verifier assembly_. **/
	public build(source: ASTVerifierSourceCode): ASTVerifierContract {
		const active_rules: ASTSourceRuleContract[] = [];
		const signature = this.select_active_rules(source, active_rules);
		return this.filtered_verifier(signature, active_rules);
	}

	/** Responsibilities: _unfiltered verifier caching_. **/
	public unfiltered_verifier(): ASTVerifierContract {
		const cached = this._unfiltered_verifier_cache.get(true);
		if (cached !== undefined) {
			return cached;
		}
		const verifier = this.compose_verifier(this._rules);
		this._unfiltered_verifier_cache.set(true, verifier);
		return verifier;
	}

	/** Responsibilities: _node-kind path registration_. **/
	public register(rule: ASTSourceRuleContract, node_kinds: readonly ts.SyntaxKind[]): void {
		let paths = this._paths_by_rule.get(rule);
		if (paths === undefined) {
			paths = [];
			this._paths_by_rule.set(rule, paths);
			this._rules.push(rule);
		}
		this._signature_verifier_cache.clear();
		this._unfiltered_verifier_cache.clear();
		for (const node_kind of node_kinds) {
			const predicate = new ASTNodeKindPredicate(node_kind, ASTAncestorRelation.Parent);
			paths.push(new ASTVerifierPath([predicate], rule));
		}
	}

	/** Responsibilities: _predicate path registration_. **/
	public register_path(rule: ASTSourceRuleContract, predicates: readonly ASTPredicateContract[]): void {
		let paths = this._paths_by_rule.get(rule);
		if (paths === undefined) {
			paths = [];
			this._paths_by_rule.set(rule, paths);
			this._rules.push(rule);
		}
		this._signature_verifier_cache.clear();
		this._unfiltered_verifier_cache.clear();
		paths.push(new ASTVerifierPath(predicates, rule));
	}
}
