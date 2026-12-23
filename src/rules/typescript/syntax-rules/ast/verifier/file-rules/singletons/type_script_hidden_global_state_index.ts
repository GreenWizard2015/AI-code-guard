import type { StringNumberSetMap } from "src/analysis_types";
import type { RuleContextContract } from "src/linting/types";
import { DiagnosticRule } from "src/model/diagnostic_rule";
import type { DiagnosticRuleContract } from "src/model/protocols";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptGlobalCollectionRegistryContract,
	TypeScriptHiddenGlobalStateIndexContract,
	TypeScriptHiddenGlobalStateMutationRequest,
	TypeScriptHiddenGlobalStateReadRequest,
	TypeScriptHiddenGlobalStateReportRequest,
} from "src/typescript_analysis_types";
import ts from "typescript";

/** Responsibilities: _shared mutation ownership_, _hidden state reporting_. **/
export class TypeScriptHiddenGlobalStateIndex implements TypeScriptHiddenGlobalStateIndexContract {
	private readonly _registry: TypeScriptGlobalCollectionRegistryContract;
	private readonly _collection_mutators: ReadonlySet<string>;
	private readonly _assignment_kinds: ReadonlySet<ts.SyntaxKind>;
	private readonly _hidden_global_rule: DiagnosticRuleContract;
	private readonly _mutations_by_context: WeakMap<RuleContextContract, ts.Node[]>;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _named callable classification_. **/
	private named_callable(candidate: ts.SignatureDeclaration): boolean {
		return this._typescript.callable_declaration.function_declaration(candidate).visit(
			() => true,
			() =>
				this._typescript.callable_declaration.method_declaration(candidate).visit(
					() => true,
					() =>
						this._typescript.declaration_structure.constructor_declaration(candidate).visit(
							() => true,
							() =>
								this._typescript.callable_declaration.getter_declaration(candidate).visit(
									() => true,
									() =>
										this._typescript.callable_declaration.setter_declaration(candidate).visit(
											() => true,
											() => false,
										),
								),
						),
				),
		);
	}

	/** Responsibilities: _collection assignment mutation_. **/
	private mutated_assignment(candidate: ts.BinaryExpression): string {
		if (!this._assignment_kinds.has(candidate.operatorToken.kind)) {
			return "";
		}
		return this._typescript.syntax.identifier(candidate.left).visit(
			(identifier) => this._registry.binding(identifier),
			() => "",
		);
	}

	/** Responsibilities: _collection method mutation_. **/
	private mutated_call(candidate: ts.CallExpression): string {
		return this._typescript.expression_shape.property_access_expression(candidate.expression).visit(
			(property_access) =>
				this._typescript.syntax.identifier(property_access.expression).visit(
					(identifier) => {
						const collection = this._registry.binding(identifier);
						if (!collection || !this._collection_mutators.has(property_access.name.text)) {
							return "";
						}
						return collection;
					},
					() => "",
				),
			() => "",
		);
	}

	/** Responsibilities: _named callable ownership_. **/
	private append_named_owner(candidate: ts.Node, owners: StringNumberSetMap, collection: string): boolean {
		return this._typescript.callable_declaration.function_like(candidate).visit(
			(callable) => {
				if (!this.named_callable(callable)) {
					return false;
				}
				let callable_owners = owners.get(collection);
				if (callable_owners === undefined) {
					callable_owners = new Set<number>();
					owners.set(collection, callable_owners);
				}
				callable_owners.add(callable.getStart());
				return true;
			},
			() => false,
		);
	}

	/** Responsibilities: _collection callable ownership_. **/
	private append_owner(target: ts.Node, owners: StringNumberSetMap, collection: string): void {
		let current = target;
		while (true) {
			const is_source_file = this._typescript.syntax.source_file(current).visit(
				() => true,
				() => false,
			);
			if (is_source_file) {
				return;
			}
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
			const collection = this._typescript.expression_construction.binary_expression(node).visit(
				(expression) => this.mutated_assignment(expression),
				() =>
					this._typescript.expression_construction.call_expression(node).visit(
						(expression) => this.mutated_call(expression),
						() => "",
					),
			);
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
	public constructor(
		registry: TypeScriptGlobalCollectionRegistryContract,
		typescript: TypeScriptModuleAdapterDependencies,
	) {
		this._registry = registry;
		this._typescript = typescript;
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
