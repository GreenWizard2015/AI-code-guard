import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import ts from "typescript";

/** Responsibilities: _block variable lifetime_, _module assignment ownership_. **/
export class BlockVariableEscapeAnalysis {
	private readonly _source_file: ts.SourceFile;
	private readonly _variable_name: string;
	private readonly _module_names: ReadonlySet<string>;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _identifier occurrence_. **/
	private references_name(body: ts.ConciseBody, name: string): boolean {
		let found = false;
		const visit = (node: ts.Node): void => {
			if (found) {
				return;
			}
			this._typescript.syntax.identifier(node).visit(
				(identifier) => {
					if (identifier.text === name) {
						found = true;
						return;
					}
					this._typescript.traversal.for_each_child(node, visit);
				},
				() => this._typescript.traversal.for_each_child(node, visit),
			);
		};
		visit(body);
		return found;
	}

	/** Responsibilities: _module assignment target_. **/
	private assigns_module_variable(function_node: ts.Node): boolean {
		if (function_node.getSourceFile() !== this._source_file) {
			return false;
		}
		const parent = function_node.parent;
		return this._typescript.expression_construction.binary_expression(parent).visit(
			(assignment) => {
				if (assignment.operatorToken.kind !== ts.SyntaxKind.EqualsToken) {
					return false;
				}
				return this._typescript.syntax.identifier(assignment.left).visit(
					(name) => this._module_names.has(name.text),
					() => false,
				);
			},
			() => false,
		);
	}

	/** Responsibilities: _module variable lifetime_. **/
	private closure_escape(callable_node: ts.Node, body: ts.ConciseBody): boolean {
		if (!this.references_name(body, this._variable_name)) {
			return false;
		}
		return this.assigns_module_variable(callable_node);
	}

	/** Responsibilities: _declaration body analysis_. **/
	private escapes_declaration_body(function_node: ts.FunctionLikeDeclaration): boolean {
		if (function_node.body === undefined) {
			return false;
		}
		return this.closure_escape(function_node, function_node.body);
	}

	/** Responsibilities: _function lexical scope_. **/
	public constructor(
		source_file: ts.SourceFile,
		variable_name: string,
		module_names: ReadonlySet<string>,
		typescript: TypeScriptModuleAdapterDependencies,
	) {
		this._source_file = source_file;
		this._variable_name = variable_name;
		this._module_names = module_names;
		this._typescript = typescript;
	}

	/** Responsibilities: _function reference state_. **/
	public escapes(function_node: ts.Node): boolean {
		return this._typescript.expression_construction.arrow_function(function_node).visit(
			(arrow) => this.closure_escape(arrow, arrow.body),
			() =>
				this._typescript.callable_declaration.function_expression(function_node).visit(
					(expression) => this.closure_escape(expression, expression.body),
					() =>
						this._typescript.callable_declaration.function_declaration(function_node).visit(
							(declaration) => this.escapes_declaration_body(declaration),
							() =>
								this._typescript.callable_declaration.method_declaration(function_node).visit(
									(method) => this.escapes_declaration_body(method),
									() => false,
								),
						),
				),
		);
	}

	/** Responsibilities: _block closure references_. **/
	public escapes_block(block: ts.Block): boolean {
		let escaped = false;
		const visit = (node: ts.Node): void => {
			if (escaped) {
				return;
			}
			this._typescript.callable_declaration.function_like(node).visit(
				(callable) => {
					if (this.escapes(callable)) {
						escaped = true;
					}
				},
				() => this._typescript.traversal.for_each_child(node, visit),
			);
		};
		visit(block);
		return escaped;
	}
}
