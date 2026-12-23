import type {
	TypeScriptAstAdapterDependencies,
	TypeScriptAstTraversalAdapterProtocol,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstMemberDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type {
	CallableProcessArgumentClassifier,
	HelperCallNameQuery,
	HelperCallProcessSearchRequest,
	HelperProcessQuery,
} from "src/type_script_create_require_import_collector_types";
import type { ProcessCallTraversalContext } from "src/type_script_create_require_import_collector_types";
import ts from "typescript";

/** Responsibilities: _helper alias discovery_, _process argument reachability_. **/
class TypeScriptCreateRequireProcessCallGraph {
	private readonly _source_file: ts.SourceFile;
	private readonly _helper_names: Set<string>;
	private readonly _expression_shapes: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _declaration_members: TypeScriptAstMemberDeclarationAdapterProtocol;
	private readonly _child_traversal: TypeScriptAstTraversalAdapterProtocol;

	/** Responsibilities: _variable helper alias recognition_. **/
	private append_variable_alias(node: ts.VariableDeclaration): void {
		if (!this._expression_shapes.is_identifier(node.name)) {
			return;
		}
		const initializer = node.initializer;
		if (initializer === undefined || !this._expression_shapes.is_identifier(initializer)) {
			return;
		}
		if (!this._helper_names.has(initializer.text)) {
			return;
		}
		this._helper_names.add(node.name.text);
	}

	/** Responsibilities: _assignment helper alias recognition_. **/
	private append_assignment_alias(node: ts.BinaryExpression): void {
		if (node.operatorToken.kind !== ts.SyntaxKind.EqualsToken) {
			return;
		}
		if (!this._expression_shapes.is_identifier(node.left)) {
			return;
		}
		if (!this._expression_shapes.is_identifier(node.right)) {
			return;
		}
		if (!this._helper_names.has(node.right.text)) {
			return;
		}
		this._helper_names.add(node.left.text);
	}

	/** Responsibilities: _helper alias discovery_. **/
	private append_aliases(): void {
		const visit = (node: ts.Node): void => {
			if (this._declaration_members.is_variable_declaration(node)) {
				this.append_variable_alias(node);
			}
			if (this._expression_shapes.is_binary_expression(node)) {
				this.append_assignment_alias(node);
			}
			this._child_traversal.for_each_child(node, visit);
		};
		visit(this._source_file);
	}

	/** Responsibilities: _helper call name recognition_. **/
	private helper_call_name(query: HelperCallNameQuery): boolean {
		if (this._expression_shapes.is_identifier(query.expression)) {
			return query.names.has(query.expression.text);
		}
		if (!this._expression_shapes.is_property_access(query.expression)) {
			return false;
		}
		if (!this._expression_shapes.is_identifier(query.expression.expression)) {
			return false;
		}
		return query.names.has(`${query.expression.expression.text}.${query.expression.name.text}`);
	}

	/** Responsibilities: _helper call classification_. **/
	private named_helper_call(node: ts.Node, names: ReadonlySet<string>): boolean {
		if (!this._expression_shapes.is_call_expression(node)) {
			return false;
		}
		return this.helper_call_name({
			expression: node.expression,
			names,
		});
	}

	/** Responsibilities: _helper call traversal_. **/
	private argument_matches_process(
		call: ts.CallExpression,
		query: HelperProcessQuery,
		classifier: CallableProcessArgumentClassifier,
	): boolean {
		const argument = call.arguments[query.parameter_index];
		if (argument === undefined) {
			return false;
		}
		return classifier({
			argument,
			parameter: query.parameter,
			parameter_name: query.parameter_name,
			call,
		});
	}

	/** Responsibilities: _helper call traversal_. **/
	private visit_calls(request: ProcessCallTraversalContext): boolean {
		if (!this._expression_shapes.is_call_expression(request.node)) {
			return this.visit_children(request);
		}
		const helper_call = this.named_helper_call(request.node, request.query.helper_names);
		if (!helper_call) {
			return this.visit_children(request);
		}
		if (this.argument_matches_process(request.node, request.query.helper_request, request.classifier)) {
			return true;
		}
		return this.visit_children(request);
	}

	/** Responsibilities: _helper child traversal_. **/
	private visit_children(request: ProcessCallTraversalContext): boolean {
		let found = false;
		this._child_traversal.for_each_child(request.node, (child) => {
			if (!found) {
				found = this.visit_calls({ ...request, node: child });
			}
		});
		return found;
	}

	/** Responsibilities: _process reachability initialization_. **/
	public constructor(source_file: ts.SourceFile, ast_adapters: TypeScriptAstAdapterDependencies) {
		this._source_file = source_file;
		this._helper_names = new Set<string>();
		this._expression_shapes = ast_adapters.expressions.shape;
		this._declaration_members = ast_adapters.declarations.members;
		this._child_traversal = ast_adapters.compiler.traversal;
	}

	/** Responsibilities: _helper alias inventory_. **/
	public helper_aliases(name: string): ReadonlySet<string> {
		this._helper_names.clear();
		this._helper_names.add(name);
		let previous_name_count = -1;
		while (previous_name_count !== this._helper_names.size) {
			previous_name_count = this._helper_names.size;
			this.append_aliases();
		}
		return new Set(this._helper_names);
	}

	/** Responsibilities: _helper call process classification_. **/
	public receives_process(request: HelperCallProcessSearchRequest): boolean {
		const helper_names = this.helper_aliases(request.helper_request.name);
		return this.visit_calls({
			node: this._source_file,
			query: { helper_request: request.helper_request, helper_names },
			classifier: request.classifier,
		});
	}
}

export {
	TypeScriptCreateRequireProcessCallGraph,
	TypeScriptCreateRequireProcessCallGraph as TypeScriptProcessArgumentCallGraph,
};
