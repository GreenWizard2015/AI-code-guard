import { TypeScriptDestructuredHelperInstanceIndex } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/imported-helpers/type_script_destructured_helper_instance_index";
import type {
	CallableImportedHelperFactoryLookup,
	CallableImportedHelperSourceLookup,
	ExistingHelperInstanceAliasQuery,
	HelperInstanceValueQuery,
	ImportedHelperInstanceIndexRequest,
	ImportedHelperProcessSource,
	NewHelperInstanceAliasQuery,
} from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/imported-helpers/type_script_imported_helper_usage_types";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import ts from "typescript";

/** Responsibilities: _imported helper instances_, _instance alias resolution_. **/
export class TypeScriptImportedHelperInstanceIndex {
	private readonly _scopes: readonly ts.Node[];
	private readonly _helper_source_for: CallableImportedHelperSourceLookup;
	private readonly _factory_returns_helper: CallableImportedHelperFactoryLookup;
	private readonly _instances: Map<string, ImportedHelperProcessSource>;
	private readonly _destructured: TypeScriptDestructuredHelperInstanceIndex;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _new expression instance alias_. **/
	private append_new_instance(request: NewHelperInstanceAliasQuery): void {
		this._typescript.syntax.identifier(request.expression.expression).visit(
			(identifier) => {
				const imported = this._helper_source_for({
					name: identifier.text,
					location: request.location,
					visited: new Set(),
				});
				imported.visit(
					() => undefined,
					(source) => this._instances.set(request.alias, source),
				);
			},
			() => undefined,
		);
	}

	/** Responsibilities: _instance value classification_. **/
	private append_instance_value(request: HelperInstanceValueQuery): void {
		this._typescript.expression_construction.new_expression(request.value).visit(
			(expression) =>
				this.append_new_instance({ alias: request.alias, expression, location: request.location }),
			() =>
				this._typescript.expression_construction.call_expression(request.value).visit(
					(call) => {
						const imported = this._factory_returns_helper({ call, instances: this._instances });
						imported.visit(
							() => undefined,
							(source) => this._instances.set(request.alias, source),
						);
					},
					() =>
						this._typescript.syntax.identifier(request.value).visit(
							(identifier) =>
								this.append_existing_instance({ alias: request.alias, source_alias: identifier.text }),
							() => undefined,
						),
				),
		);
	}

	/** Responsibilities: _existing instance alias_. **/
	private append_existing_instance(request: ExistingHelperInstanceAliasQuery): void {
		const imported = this._instances.get(request.source_alias);
		if (imported !== undefined) {
			this._instances.set(request.alias, imported);
		}
	}

	/** Responsibilities: _variable instance alias_. **/
	private append_variable_instance(node: ts.VariableDeclaration): void {
		this._typescript.syntax.identifier(node.name).visit(
			(name) => {
				if (node.initializer !== undefined) {
					this.append_instance_value({ alias: name.text, value: node.initializer, location: node });
				}
			},
			() => undefined,
		);
	}

	/** Responsibilities: _assignment instance alias_. **/
	private append_assignment_instance(node: ts.BinaryExpression): void {
		if (node.operatorToken.kind !== ts.SyntaxKind.EqualsToken) {
			return;
		}
		this._typescript.syntax.identifier(node.left).visit(
			(left) => this.append_instance_value({ alias: left.text, value: node.right, location: node }),
			() => undefined,
		);
	}

	/** Responsibilities: _instance declaration traversal_. **/
	private visit_instance_node(node: ts.Node): void {
		this._typescript.member_declaration.variable_declaration(node).visit(
			(declaration) => {
				this._destructured.append(declaration);
				this.append_variable_instance(declaration);
			},
			() => undefined,
		);
		this._typescript.expression_construction.binary_expression(node).visit(
			(expression) => this.append_assignment_instance(expression),
			() => undefined,
		);
		this._typescript.traversal.for_each_child(node, (child) => this.visit_instance_node(child));
	}

	/** Responsibilities: _instance index initialization_. **/
	public constructor(request: ImportedHelperInstanceIndexRequest, typescript: TypeScriptModuleAdapterDependencies) {
		this._typescript = typescript;
		this._scopes = request.scopes;
		this._helper_source_for = request.helper_source_for;
		this._factory_returns_helper = request.factory_returns_helper;
		this._instances = new Map<string, ImportedHelperProcessSource>();
		this._destructured = new TypeScriptDestructuredHelperInstanceIndex(
			{
				instances: this._instances,
				helper_source_for: this._helper_source_for,
			},
			this._typescript,
		);
	}

	/** Responsibilities: _instance alias discovery_. **/
	public build(): void {
		let previous_size = -1;
		while (previous_size !== this._instances.size) {
			previous_size = this._instances.size;
			for (const scope of this._scopes) {
				this.visit_instance_node(scope);
			}
		}
	}

	/** Responsibilities: _instance inventory query_. **/
	public instances(): ReadonlyMap<string, ImportedHelperProcessSource> {
		return new Map(this._instances);
	}
}
