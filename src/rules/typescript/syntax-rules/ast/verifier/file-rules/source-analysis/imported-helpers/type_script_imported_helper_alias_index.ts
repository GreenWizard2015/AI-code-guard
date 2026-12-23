import type { ImportedHelperAliasIndexRequest } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/imported-helpers/type_script_imported_helper_usage_types";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import ts from "typescript";

/** Responsibilities: _imported helper aliases_, _alias membership_. **/
export class TypeScriptImportedHelperAliasIndex {
	private readonly _scopes: readonly ts.Node[];
	private readonly _required_names: ReadonlySet<string>;
	private readonly _names: Set<string>;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _variable alias registration_. **/
	private append_variable_alias(node: ts.VariableDeclaration): void {
		const declaration_name = this._typescript.syntax.identifier(node.name).visit(
			(name) => name,
			() => undefined,
		);
		if (declaration_name === undefined || node.initializer === undefined) {
			return;
		}
		this._typescript.syntax.identifier(node.initializer).visit(
			(initializer_name) => {
				if (this._names.has(initializer_name.text)) {
					this._names.add(declaration_name.text);
				}
			},
			() => undefined,
		);
	}

	/** Responsibilities: _assignment alias registration_. **/
	private append_assignment_alias(node: ts.BinaryExpression): void {
		if (node.operatorToken.kind !== ts.SyntaxKind.EqualsToken) {
			return;
		}
		this._typescript.syntax.identifier(node.left).visit(
			(left_name) => {
				this._typescript.syntax.identifier(node.right).visit(
					(right_name) => {
						if (this._names.has(right_name.text)) {
							this._names.add(left_name.text);
						}
					},
					() => undefined,
				);
			},
			() => undefined,
		);
	}

	/** Responsibilities: _alias syntax traversal_. **/
	private visit_alias_node(node: ts.Node): void {
		this._typescript.member_declaration.variable_declaration(node).visit(
			(declaration) => this.append_variable_alias(declaration),
			() => undefined,
		);
		this._typescript.expression_construction.binary_expression(node).visit(
			(binary) => this.append_assignment_alias(binary),
			() => undefined,
		);
		this._typescript.traversal.for_each_child(node, (child) => this.visit_alias_node(child));
	}

	/** Responsibilities: _fixed-point alias discovery_. **/
	private append_aliases(): void {
		let previous_size = -1;
		while (previous_size !== this._names.size) {
			previous_size = this._names.size;
			for (const scope of this._scopes) {
				this.visit_alias_node(scope);
			}
		}
	}

	/** Responsibilities: _alias inventory initialization_. **/
	public constructor(request: ImportedHelperAliasIndexRequest, typescript: TypeScriptModuleAdapterDependencies) {
		this._typescript = typescript;
		this._scopes = request.scopes;
		this._required_names = request.required_names;
		this._names = new Set<string>();
	}

	/** Responsibilities: _alias fixed-point construction_. **/
	public build(): void {
		for (const name of this._required_names) {
			this._names.add(name);
		}
		this.append_aliases();
	}

	/** Responsibilities: _alias inventory query_. **/
	public aliases(): ReadonlySet<string> {
		return new Set(this._names);
	}
}
