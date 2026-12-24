import type { BlockDeclarationNames } from "src/rules/typescript/syntax-rules/types/types";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _block declaration lookup_, _lexical binding shadow detection_. **/
export class TypeScriptLocalBindingShadowing {
	private readonly _names_by_block: WeakMap<ts.Block, BlockDeclarationNames>;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _nested lexical scope classification_. **/
	private nested_scope(candidate: ts.Node, statement: ts.Statement): boolean {
		if (candidate === statement) {
			return false;
		}
		const nested_scope = [
			this._typescript.statement.block(candidate).visit(
				() => true,
				() => false,
			),
			this._typescript.callable_declaration.function_like(candidate).visit(
				() => true,
				() => false,
			),
			this._typescript.declaration_structure.class_like(candidate).visit(
				() => true,
				() => false,
			),
		];
		return nested_scope.some((matched) => matched);
	}

	/** Responsibilities: _block binding lookup_. **/
	private block_declares(scope_block: ts.Block, searched_name: string): boolean {
		let names = this._names_by_block.get(scope_block);
		if (names === undefined) {
			names = this.block_declarations(scope_block);
			this._names_by_block.set(scope_block, names);
		}
		return names.has(searched_name);
	}

	/** Responsibilities: _block declaration index_. **/
	private block_declarations(scope_block: ts.Block): ReadonlySet<string> {
		const names = new Set<string>();
		for (const statement of scope_block.statements) {
			this.collect_statement_names(statement, statement, names);
		}
		return names;
	}

	/** Responsibilities: _statement declaration traversal_. **/
	private collect_statement_names(node: ts.Node, statement: ts.Statement, names: Set<string>): void {
		if (this.nested_scope(node, statement)) {
			return;
		}
		this.append_declarations(node, names);
		this._typescript.traversal.for_each_child(node, (child) => this.collect_statement_names(child, statement, names));
	}

	/** Responsibilities: _declaration name collection_. **/
	private append_declarations(node: ts.Node, names: Set<string>): void {
		this._typescript.member_declaration.variable_declaration(node).visit(
			(declaration) =>
				this._typescript.syntax.identifier(declaration.name).visit(
					(identifier) => names.add(identifier.text),
					() => undefined,
				),
			() => undefined,
		);
		this._typescript.callable_declaration.function_declaration(node).visit(
			(declaration) => {
				if (declaration.name !== undefined) {
					names.add(declaration.name.text);
				}
			},
			() => undefined,
		);
		this._typescript.declaration_structure.class_declaration(node).visit(
			(declaration) => {
				if (declaration.name !== undefined) {
					names.add(declaration.name.text);
				}
			},
			() => undefined,
		);
	}

	/** Responsibilities: _local declaration index initialization_. **/
	public constructor(typescript: TypeScriptModuleAdapterDependencies) {
		this._names_by_block = new WeakMap<ts.Block, BlockDeclarationNames>();
		this._typescript = typescript;
	}

	/** Responsibilities: _local binding shadow lookup_. **/
	public shadowed_local(local_candidate: ts.Node, local_owner: ts.Node, local_name: string): boolean {
		let current = local_candidate.parent;
		while (current !== undefined) {
			if (current === local_owner) {
				break;
			}
			const declares_here = this._typescript.statement.block(current).visit(
				(block) => this.block_declares(block, local_name),
				() => false,
			);
			if (declares_here) {
				return true;
			}
			current = current.parent;
		}
		return false;
	}

	/** Responsibilities: _parameter binding shadow lookup_. **/
	public shadowed_parameter(parameter_candidate: ts.Node, parameter_owner: ts.Node, parameter_name: string): boolean {
		const matching_parameter = this._typescript.callable_declaration.function_like(parameter_owner).visit(
			(callable) => {
				for (const parameter of callable.parameters) {
					const matches_name = this._typescript.syntax.identifier(parameter.name).visit(
						(name) => name.text === parameter_name,
						() => false,
					);
					if (matches_name) {
						return true;
					}
				}
				return false;
			},
			() => false,
		);
		if (matching_parameter) {
			return true;
		}
		return this.shadowed_local(parameter_candidate, parameter_owner, parameter_name);
	}
}
