import type { TypeScriptStructuralDowncastContract } from "src/rules/typescript/syntax-rules/expressions/protocols";
import type {
	DowncastBranchQuery,
	DowncastQuery,
	MethodCallSearch,
} from "src/rules/typescript/syntax-rules/types/structural/type_script_downcast_protocols";
import { TypeScriptImplementedTypeIndex } from "src/rules/typescript/syntax-rules/types/structural/type_script_implemented_type_index";
import type {
	TypeScriptImplementedTypeIndexContract,
	TypeScriptLocalBindingShadowingContract,
} from "src/rules/typescript/syntax-rules/types/types";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import ts from "typescript";

/** Responsibilities: _protocol downcast analysis_, _source contract index caching_. **/
export class TypeScriptStructuralDowncast implements TypeScriptStructuralDowncastContract {
	private readonly _indexes: WeakMap<ts.SourceFile, TypeScriptImplementedTypeIndexContract>;
	private readonly _local_binding_shadowing: TypeScriptLocalBindingShadowingContract;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _nearest callable ownership_. **/
	private owner(guard: ts.Node): ts.Node {
		let current = guard.parent;
		while (current !== undefined) {
			const owner = this._typescript.callable_declaration.function_like(current).visit(
				(callable) => callable,
				() => undefined,
			);
			if (owner !== undefined) {
				return owner;
			}
			current = current.parent;
		}
		return guard.getSourceFile();
	}

	/** Responsibilities: _callable parameter contract lookup_. **/
	private parameter_contract(owner: ts.Node, parameter_name: string): string {
		return this._typescript.callable_declaration.function_like(owner).visit(
			(callable) => {
				for (const parameter of callable.parameters) {
					const matches_name = this._typescript.syntax.identifier(parameter.name).visit(
						(name) => name.text === parameter_name,
						() => false,
					);
					if (!matches_name) {
						continue;
					}
					if (parameter.type === undefined) {
						return "";
					}
					return this._typescript.type_syntax.type_reference_node(parameter.type).visit(
						(type_reference) =>
							this._typescript.syntax.identifier(type_reference.typeName).visit(
								(type_name) => type_name.text,
								() => "",
							),
						() => "",
					);
				}
				return "";
			},
			() => "",
		);
	}

	/** Responsibilities: _implementation-only call search_. **/
	private nested_callable(candidate_node: ts.Node, nested_search: MethodCallSearch): boolean {
		if (candidate_node === nested_search.body) {
			return false;
		}
		return this._typescript.callable_declaration.function_like(candidate_node).visit(
			() => true,
			() => false,
		);
	}

	/** Responsibilities: _implementation method call match_. **/
	private matching_implementation_call(call_candidate: ts.Node, match_search: MethodCallSearch): boolean {
		return this._typescript.expression_construction.call_expression(call_candidate).visit(
			(call) =>
				this._typescript.expression_shape.property_access_expression(call.expression).visit(
					(property) =>
						this._typescript.syntax.identifier(property.expression).visit(
							(receiver) =>
								receiver.text === match_search.receiver && !match_search.contract_members.has(property.name.text),
							() => false,
						),
					() => false,
				),
			() => false,
		);
	}

	/** Responsibilities: _implementation call classification_. **/
	private visit_implementation_node(
		implementation_node: ts.Node,
		traversal_search: MethodCallSearch,
		pending_nodes: ts.Node[],
	): boolean {
		if (this.nested_callable(implementation_node, traversal_search)) {
			return false;
		}
		if (this.matching_implementation_call(implementation_node, traversal_search)) {
			return true;
		}
		this._typescript.traversal.for_each_child(implementation_node, (child) => pending_nodes.push(child));
		return false;
	}

	/** Responsibilities: _implementation-only call search_. **/
	private implementation_call(implementation_search: MethodCallSearch): boolean {
		const pending: ts.Node[] = [implementation_search.body];
		while (pending.length > 0) {
			const node = pending.pop();
			if (node !== undefined && this.visit_implementation_node(node, implementation_search, pending)) {
				return true;
			}
		}
		return false;
	}

	/** Responsibilities: _parenthesized guard removal_. **/
	private guard_expression(candidate: ts.BinaryExpression): ts.Expression {
		let expression: ts.Expression = candidate;
		while (true) {
			const parenthesized = this._typescript.expression_shape.parenthesized_expression(expression.parent).visit(
				(parent) => parent,
				() => undefined,
			);
			if (parenthesized === undefined) {
				break;
			}
			expression = parenthesized;
		}
		return expression;
	}

	/** Responsibilities: _downcast branch analysis_. **/
	private reports_downcast(candidate: DowncastBranchQuery): boolean {
		const receiver = this._typescript.syntax.identifier(candidate.condition.left).visit(
			(identifier) => identifier.text,
			() => "",
		);
		if (receiver.length === 0) {
			return false;
		}
		const implementation = this._typescript.syntax.identifier(candidate.condition.right).visit(
			(identifier) => identifier.text,
			() => "",
		);
		if (implementation.length === 0) {
			return false;
		}
		const query: DowncastQuery = {
			...candidate,
			receiver,
			implementation,
		};
		return this.reports_concrete_downcast(query);
	}

	/** Responsibilities: _unshadowed contract member lookup_. **/
	private usable_contract_members(query: DowncastQuery, owner: ts.Node): ReadonlySet<string> {
		if (this._local_binding_shadowing.shadowed_local(query.condition, owner, query.receiver)) {
			return new Set();
		}
		if (this._local_binding_shadowing.shadowed_parameter(query.condition, owner, query.implementation)) {
			return new Set();
		}
		const contract = this.parameter_contract(owner, query.receiver);
		return query.index.implemented_members(query.implementation, contract);
	}

	/** Responsibilities: _concrete downcast evidence evaluation_. **/
	private reports_concrete_downcast(query: DowncastQuery): boolean {
		const owner = this.owner(query.condition);
		if (owner === query.condition.getSourceFile()) {
			return false;
		}
		const members = this.usable_contract_members(query, owner);
		if (members.size === 0) {
			return false;
		}
		return this.implementation_call({
			body: query.branch.thenStatement,
			receiver: query.receiver,
			contract_members: members,
		});
	}

	/** Responsibilities: _protocol downcast analyzer setup_. **/
	public constructor(
		local_binding_shadowing: TypeScriptLocalBindingShadowingContract,
		typescript: TypeScriptModuleAdapterDependencies,
	) {
		this._indexes = new WeakMap();
		this._local_binding_shadowing = local_binding_shadowing;
		this._typescript = typescript;
	}

	/** Responsibilities: _source contract membership caching_. **/
	public prepare(source_file: ts.SourceFile): TypeScriptImplementedTypeIndexContract {
		const cached = this._indexes.get(source_file);
		if (cached !== undefined) {
			return cached;
		}
		const index = new TypeScriptImplementedTypeIndex(this._typescript);
		index.prepare(source_file);
		this._indexes.set(source_file, index);
		return index;
	}

	/** Responsibilities: _instanceof guard downcast analysis_. **/
	public reports(candidate: ts.Node): boolean {
		return this._typescript.expression_construction.binary_expression(candidate).visit(
			(binary) => {
				if (binary.operatorToken.kind !== ts.SyntaxKind.InstanceOfKeyword) {
					return false;
				}
				const expression = this.guard_expression(binary);
				return this._typescript.statement.if_statement(expression.parent).visit(
					(branch) =>
						branch.expression === expression &&
						this.reports_downcast({
							condition: binary,
							branch,
							index: this.prepare(binary.getSourceFile()),
						}),
					() => false,
				);
			},
			() => false,
		);
	}
}
