import { ProcessReceiverHelperArguments } from "src/parser/analysis/module-resolution/process_receiver/process_receiver_helper_arguments";
import { ProcessReceiverObjectAliases } from "src/parser/analysis/module-resolution/process_receiver/process_receiver_object_aliases";
import { TypeScriptCreateRequireProcessHelperResolver } from "src/parser/analysis/module-resolution/process_receiver/type_script_process_helper_provenance";
import { TypeScriptSourceBindings } from "src/parser/analysis/module-resolution/process_receiver/type_script_source_bindings";
import type {
	ProcessHelperProvenanceContract,
	ProcessObjectLookupContract,
	ProcessReceiverHelperArgumentsContract,
	ProcessReceiverObjectAliasesContract,
} from "src/parser/analysis/module-resolution/protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptAstMemberDeclarationAdapterProtocol,
	TypeScriptAstNamedDeclarationAdapterProtocol,
} from "src/type_script_ast_declaration_adapter_protocols";
import type {
	TypeScriptAstExpressionShapeAdapterProtocol,
	TypeScriptAstExpressionWrapperAdapterProtocol,
} from "src/type_script_ast_expression_adapter_protocols";
import type { TypeScriptAstLoopStatementAdapterProtocol } from "src/type_script_ast_statement_adapter_protocols";
import type {
	ProcessIdentifierQuery,
	ProcessReceiverQuery,
	ProcessShadowQuery,
} from "src/type_script_create_require_import_collector_types";
import type { LoaderBindings } from "src/worker_types";
import type ts from "typescript";

/** Responsibilities: _process receiver provenance_, _global process identity_. **/
export class TypeScriptProcessReceiver {
	private readonly _bindings: LoaderBindings;
	private readonly _helpers: ProcessHelperProvenanceContract;
	private readonly _objects: ProcessObjectLookupContract;
	private readonly _helper_arguments: ProcessReceiverHelperArgumentsContract;
	private readonly _object_aliases: ProcessReceiverObjectAliasesContract;
	private readonly _loop_statements: TypeScriptAstLoopStatementAdapterProtocol;
	private readonly _named_declarations: TypeScriptAstNamedDeclarationAdapterProtocol;
	private readonly _member_declarations: TypeScriptAstMemberDeclarationAdapterProtocol;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _expression_wrappers: TypeScriptAstExpressionWrapperAdapterProtocol;

	/** Responsibilities: _scope statement access_. **/
	private scope_statements(scope: ts.Node): readonly ts.Statement[] {
		if (this._loop_statements.is_block(scope)) {
			return scope.statements;
		}
		if (this._named_declarations.is_source_file(scope)) {
			return scope.statements;
		}
		return [];
	}

	/** Responsibilities: _process variable binding_. **/
	private statements_bind_process(statements: readonly ts.Statement[]): boolean {
		return statements.some(
			(statement) =>
				this._member_declarations.is_variable_statement(statement) &&
				statement.declarationList.declarations.some(
					(declaration) =>
						this._expression_shape.is_identifier(declaration.name) && declaration.name.text === "process",
				),
		);
	}

	/** Responsibilities: _process parameter binding_. **/
	private has_process_parameter(callable_scope: ts.Node): boolean {
		let process_parameter = false;
		callable_scope.forEachChild((child) => {
			const is_process_parameter =
				this._member_declarations.is_parameter(child) &&
				this._expression_shape.is_identifier(child.name) &&
				child.name.text === "process";
			if (is_process_parameter) {
				process_parameter = true;
			}
		});
		return process_parameter;
	}

	/** Responsibilities: _process declaration scope lookup_. **/
	private scope_binds_process(scope: ts.Node): boolean {
		if (this.statements_bind_process(this.scope_statements(scope))) {
			return true;
		}
		return this.has_process_parameter(scope);
	}

	/** Responsibilities: _process binding shadowing_. **/
	private process_shadowed(query: ProcessShadowQuery): boolean {
		let scope: ts.Node | undefined = query.call.parent;
		while (scope !== undefined) {
			if (this.scope_binds_process(scope)) {
				return true;
			}
			scope = scope.parent;
		}
		return false;
	}

	/** Responsibilities: _transparent expression wrappers_. **/
	private unwrap_expression(expression: ts.Expression): ts.Expression {
		if (this._expression_wrappers.is_parenthesized_expression(expression)) {
			return expression.expression;
		}
		if (this._expression_wrappers.is_as_expression(expression)) {
			return expression.expression;
		}
		if (this._expression_wrappers.is_satisfies_expression(expression)) {
			return expression.expression;
		}
		if (this._expression_wrappers.is_non_null(expression)) {
			return expression.expression;
		}
		return expression;
	}

	/** Responsibilities: _process identifier aliases_. **/
	private process_identifier_alias(alias_query: ProcessIdentifierQuery, alias_name: string): boolean {
		if (alias_query.visited.has(alias_name)) {
			return false;
		}
		const initializer = this._objects.variable_initializer({ name: alias_name, location: alias_query.call });
		if (initializer.kind() !== "found") {
			return false;
		}
		const visited = new Set(alias_query.visited);
		visited.add(alias_name);
		return initializer.visit(
			() => false,
			(expression) =>
				this.recognizes_process_receiver({
					expression,
					call: alias_query.call,
					visited,
				}),
			() => false,
		);
	}

	/** Responsibilities: _process resolver initialization_. **/
	public constructor(
		source_file: ts.SourceFile,
		bindings: LoaderBindings,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._loop_statements = ast_adapters.statements.loops;
		this._named_declarations = ast_adapters.declarations.named;
		this._member_declarations = ast_adapters.declarations.members;
		this._expression_shape = ast_adapters.expressions.shape;
		this._expression_wrappers = ast_adapters.expressions.wrappers;
		const helpers = new TypeScriptCreateRequireProcessHelperResolver(source_file, ast_adapters);
		const objects = new TypeScriptSourceBindings(source_file, ast_adapters);
		const recognize_receiver = (query: ProcessReceiverQuery): boolean => this.recognizes_process_receiver(query);
		this._bindings = bindings;
		this._helpers = helpers;
		this._objects = objects;
		this._helper_arguments = new ProcessReceiverHelperArguments({
			helpers,
			objects,
			recognizes_process_receiver: recognize_receiver,
		});
		this._object_aliases = new ProcessReceiverObjectAliases(bindings, objects, recognize_receiver, ast_adapters);
	}

	/** Responsibilities: _process identifier classification_. **/
	public recognizes_process_identifier(query: ProcessIdentifierQuery): boolean {
		const name = query.expression.text;
		if (this._bindings.process_objects.has(name)) {
			return true;
		}
		const helper_process = this._helpers.node_process_parameter({ call: query.call, name }, (argument_query) =>
			this._helper_arguments.recognizes_process_argument(argument_query),
		);
		if (helper_process) {
			return true;
		}
		if (name === "process") {
			const shadowed = this.process_shadowed({ call: query.call });
			if (!shadowed) {
				return true;
			}
		}
		return this.process_identifier_alias(query, name);
	}

	/** Responsibilities: _process receiver classification_. **/
	public recognizes_process_receiver(query: ProcessReceiverQuery): boolean {
		const expression = this.unwrap_expression(query.expression);
		if (expression !== query.expression) {
			return this.recognizes_process_receiver({ ...query, expression });
		}
		if (this._expression_shape.is_identifier(expression)) {
			return this.recognizes_process_identifier({ ...query, expression });
		}
		if (this._expression_shape.is_property_access(expression)) {
			return this._object_aliases.property({ ...query, expression });
		}
		if (this._expression_shape.is_element_access(expression)) {
			return this._object_aliases.element({ ...query, expression });
		}
		return false;
	}
}
