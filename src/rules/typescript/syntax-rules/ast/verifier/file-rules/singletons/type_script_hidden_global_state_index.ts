import type { StringNumberSetMap } from "src/analysis_types";
import { DiagnosticRule } from "src/model/diagnostic_rule";
import type { DiagnosticRuleContract } from "src/model/protocols";
import type {
	TypeScriptGlobalCollectionRegistryContract,
	TypeScriptHiddenGlobalStateIndexContract,
	TypeScriptHiddenGlobalStateMutationRequest,
	TypeScriptHiddenGlobalStateReadRequest,
	TypeScriptHiddenGlobalStateReportRequest,
} from "src/rules/typescript/syntax-rules/types";
import type { RuleContextContract } from "src/types";
import ts from "typescript";

/** Responsibilities: _shared mutation ownership_, _hidden state reporting_. **/
export class TypeScriptHiddenGlobalStateIndex implements TypeScriptHiddenGlobalStateIndexContract {
	private readonly _registry: TypeScriptGlobalCollectionRegistryContract;
	private readonly _collection_mutators: ReadonlySet<string>;
	private readonly _assignment_kinds: ReadonlySet<ts.SyntaxKind>;
	private readonly _hidden_global_rule: DiagnosticRuleContract;
	private readonly _mutations_by_context: WeakMap<RuleContextContract, ts.Node[]>;

	/** Responsibilities: _named callable classification_. **/
	private named_callable(candidate: ts.SignatureDeclaration): boolean {
		if (ts.isFunctionDeclaration(candidate)) {
			return true;
		}
		if (ts.isMethodDeclaration(candidate)) {
			return true;
		}
		if (ts.isConstructorDeclaration(candidate)) {
			return true;
		}
		return ts.isGetAccessorDeclaration(candidate) || ts.isSetAccessorDeclaration(candidate);
	}

	/** Responsibilities: _collection assignment mutation_. **/
	private mutated_assignment(candidate: ts.BinaryExpression): string {
		if (!this._assignment_kinds.has(candidate.operatorToken.kind)) {
			return "";
		}
		if (!ts.isIdentifier(candidate.left)) {
			return "";
		}
		return this._registry.binding(candidate.left);
	}

	/** Responsibilities: _collection method mutation_. **/
	private mutated_call(candidate: ts.CallExpression): string {
		if (!ts.isPropertyAccessExpression(candidate.expression)) {
			return "";
		}
		if (!ts.isIdentifier(candidate.expression.expression)) {
			return "";
		}
		const collection = this._registry.binding(candidate.expression.expression);
		if (!collection || !this._collection_mutators.has(candidate.expression.name.text)) {
			return "";
		}
		return collection;
	}

	/** Responsibilities: _collection mutation lookup_. **/
	private mutated_collection(candidate: ts.Node): string {
		if (ts.isBinaryExpression(candidate)) {
			return this.mutated_assignment(candidate);
		}
		if (ts.isCallExpression(candidate)) {
			return this.mutated_call(candidate);
		}
		return "";
	}

	/** Responsibilities: _named callable ownership_. **/
	private append_named_owner(candidate: ts.Node, owners: StringNumberSetMap, collection: string): boolean {
		if (!ts.isFunctionLike(candidate) || !this.named_callable(candidate)) {
			return false;
		}
		let callable_owners = owners.get(collection);
		if (callable_owners === undefined) {
			callable_owners = new Set<number>();
			owners.set(collection, callable_owners);
		}
		callable_owners.add(candidate.getStart());
		return true;
	}

	/** Responsibilities: _collection callable ownership_. **/
	private append_owner(target: ts.Node, owners: StringNumberSetMap, collection: string): void {
		let current = target;
		while (!ts.isSourceFile(current)) {
			if (this.append_named_owner(current, owners, collection)) {
				return;
			}
			const parent = current.parent;
			if (parent === undefined) {
				return;
			}
			current = parent;
		}
	}

	/** Responsibilities: _shared collection owner index_. **/
	private collection_owners(nodes: readonly ts.Node[]): StringNumberSetMap {
		const owners: StringNumberSetMap = new Map();
		for (const node of nodes) {
			const collection = this.mutated_collection(node);
			if (collection) {
				this.append_owner(node, owners, collection);
			}
		}
		return owners;
	}

	/** Responsibilities: _shared state violation emission_. **/
	private shared_state_violation(
		context: RuleContextContract,
		file: string,
		source_file: ts.SourceFile,
		name: string,
		callable_owners: ReadonlySet<number>,
	): void {
		if (callable_owners.size < 2) {
			return;
		}
		const line = this._registry.reported_line(name, source_file);
		if (line === 0) {
			return;
		}
		context.append_violation(this._hidden_global_rule.violation(file, line));
	}

	/** Responsibilities: _mutation index initialization_. **/
	public constructor(registry: TypeScriptGlobalCollectionRegistryContract) {
		this._registry = registry;
		this._collection_mutators = new Set(["add", "clear", "delete", "pop", "push", "set", "shift", "splice", "unshift"]);
		this._assignment_kinds = new Set([
			ts.SyntaxKind.EqualsToken,
			ts.SyntaxKind.PlusEqualsToken,
			ts.SyntaxKind.MinusEqualsToken,
			ts.SyntaxKind.AsteriskEqualsToken,
			ts.SyntaxKind.SlashEqualsToken,
		]);
		this._hidden_global_rule = new DiagnosticRule("hidden-global-state");
		this._mutations_by_context = new WeakMap();
	}

	/** Responsibilities: _source mutation accumulation_. **/
	public append_mutation(request: TypeScriptHiddenGlobalStateMutationRequest): void {
		const { context, mutation } = request;
		let mutations = this._mutations_by_context.get(context);
		if (mutations === undefined) {
			mutations = [];
			this._mutations_by_context.set(context, mutations);
		}
		mutations.push(mutation);
	}

	/** Responsibilities: _source mutation retrieval_. **/
	public take_mutations(request: TypeScriptHiddenGlobalStateReadRequest): ts.Node[] {
		const { context } = request;
		const mutations = this._mutations_by_context.get(context) ?? [];
		this._mutations_by_context.delete(context);
		return mutations;
	}

	/** Responsibilities: _shared state violation reporting_. **/
	public report_shared_state(request: TypeScriptHiddenGlobalStateReportRequest): void {
		const { context, nodes } = request;
		const {
			source: { file, source_file },
		} = context.state();
		const owners = this.collection_owners(nodes);
		for (const [name, callable_owners] of owners) {
			this.shared_state_violation(context, file, source_file, name, callable_owners);
		}
	}
}
