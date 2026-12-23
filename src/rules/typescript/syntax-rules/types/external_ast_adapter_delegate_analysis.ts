import { EXTERNAL_ADAPTER_PROTOCOL_NAMES } from "src/constants";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstCallableDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type { TypeScriptAstControlStatementAdapterProtocol } from "src/type_script_ast_statement_adapter_protocols";
import type {
	TypeScriptModuleDeclarationStructureAdapterProtocol,
	TypeScriptModuleExpressionShapeAdapterProtocol,
	TypeScriptModuleSyntaxAdapterProtocol,
} from "src/type_script_module_match_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _API adapter delegation_, _AST guard analysis_. **/
export class ExternalAstAdapterDelegateAnalysis {
	private readonly _syntax: TypeScriptModuleSyntaxAdapterProtocol;
	private readonly _class_declarations: TypeScriptModuleDeclarationStructureAdapterProtocol;
	private readonly _typescript_expression_shapes: TypeScriptModuleExpressionShapeAdapterProtocol;
	private readonly _callables: TypeScriptAstCallableDeclarationAdapterProtocol;
	private readonly _return_statements: TypeScriptAstControlStatementAdapterProtocol;
	private readonly _expression_shapes: TypeScriptAstExpressionShapeAdapterProtocol;
	/** Responsibilities: _guard return type validation_. **/
	private guard_return_types(return_type: string): boolean {
		for (const type of return_type.split("|")) {
			if (!/^ts\.[A-Za-z_$][\w$]*$/u.test(type.trim())) {
				return false;
			}
		}
		return true;
	}

	/** Responsibilities: _guard predicate matching_. **/
	private matches_guard_predicate(parameter: ts.ParameterDeclaration, type_text: string): boolean {
		const guard = /^([A-Za-z_$][\w$]*)\s+is\s+(.+)$/u.exec(type_text);
		if (guard === null) {
			return false;
		}
		const parameter_name = guard[1];
		const return_type = guard[2];
		if (parameter_name === undefined || return_type === undefined) {
			return false;
		}
		if (!this.guard_return_types(return_type)) {
			return false;
		}
		return this._syntax.identifier(parameter.name).visit(
			(parameter_identifier) => parameter_name === parameter_identifier.text,
			() => false,
		);
	}

	/** Responsibilities: _adapter class protocol_. **/
	private implements_external_adapter(adapter_class: ts.Node): boolean {
		return this._class_declarations.class_like(adapter_class).visit(
			(declaration) => {
				if (declaration.heritageClauses === undefined) {
					return false;
				}
				for (const clause of declaration.heritageClauses) {
					if (!clause.getText().startsWith("implements")) {
						continue;
					}
					for (const implemented_type of clause.types) {
						if (EXTERNAL_ADAPTER_PROTOCOL_NAMES.has(implemented_type.expression.getText())) {
							return true;
						}
					}
				}
				return false;
			},
			() => false,
		);
	}

	/** Responsibilities: _forwarded API call_. **/
	private forwards_api_call(adapter_method: ts.MethodDeclaration): boolean {
		if (adapter_method.body === undefined || adapter_method.body.statements.length !== 1) {
			return false;
		}
		const statement = adapter_method.body.statements[0];
		if (statement === undefined || !this._return_statements.is_return_statement(statement)) {
			return false;
		}
		const expression = statement.expression;
		if (expression === undefined || !this._expression_shapes.is_call_expression(expression)) {
			return false;
		}
		if (!this.forwards_parameters(adapter_method.parameters, expression.arguments)) {
			return false;
		}
		return this.api_method_matches(expression, adapter_method);
	}

	/** Responsibilities: _forwarded parameter name match_. **/
	private parameter_matches(parameter: ts.ParameterDeclaration, argument: ts.Expression): boolean {
		return this._syntax.identifier(parameter.name).visit(
			(parameter_name) =>
				this._syntax.identifier(argument).visit(
					(argument_name) => argument_name.text === parameter_name.text,
					() => false,
				),
			() => false,
		);
	}

	/** Responsibilities: _API parameter forwarding_. **/
	private forwards_parameters(
		parameters: readonly ts.ParameterDeclaration[],
		arguments_list: ts.NodeArray<ts.Expression>,
	): boolean {
		if (parameters.length !== arguments_list.length) {
			return false;
		}
		for (const [index, parameter] of parameters.entries()) {
			const argument = arguments_list[index];
			if (argument === undefined) {
				return false;
			}
			if (!this.parameter_matches(parameter, argument)) {
				return false;
			}
		}
		return true;
	}

	/** Responsibilities: _TypeScript API method match_. **/
	private api_method_matches(call: ts.CallExpression, adapter_method: ts.MethodDeclaration): boolean {
		return this._typescript_expression_shapes.property_access_expression(call.expression).visit(
			(callee) =>
				this._syntax.identifier(callee.expression).visit(
					(receiver) => {
						if (receiver.text !== "ts") {
							return false;
						}
						return this._syntax.identifier(callee.name).visit(
							(callee_name) =>
								this._syntax.identifier(adapter_method.name).visit(
									(method_name) => callee_name.text === method_name.text,
									() => false,
								),
							() => false,
						);
					},
					() => false,
				),
			() => false,
		);
	}

	/** Responsibilities: _adapter analysis dependencies_. **/
	public constructor(ast_adapters: TypeScriptAstAdapterDependencies) {
		this._syntax = ast_adapters.typescript.syntax;
		this._class_declarations = ast_adapters.typescript.declaration_structure;
		this._typescript_expression_shapes = ast_adapters.typescript.expression_shape;
		this._callables = ast_adapters.declarations.callables;
		this._return_statements = ast_adapters.statements.control;
		this._expression_shapes = ast_adapters.expressions.shape;
	}

	/** Responsibilities: _external API delegate_. **/
	public external_api_delegate(adapter_member: ts.Node, source_uses_typescript: boolean): boolean {
		if (!this._callables.is_method_declaration(adapter_member)) {
			return false;
		}
		const adapter_method = adapter_member;
		if (!source_uses_typescript) {
			return false;
		}
		return this._syntax.identifier(adapter_method.name).visit(
			() => this.implements_external_adapter(adapter_method.parent) && this.forwards_api_call(adapter_method),
			() => false,
		);
	}

	/** Responsibilities: _AST guard delegate_. **/
	public ast_guard_delegate(guard_candidate: ts.Node, source_uses_typescript: boolean): boolean {
		if (!this._callables.is_method_declaration(guard_candidate)) {
			return false;
		}
		const guard_method = guard_candidate;
		if (!this.external_api_delegate(guard_method, source_uses_typescript)) {
			return false;
		}
		const parameter = guard_method.parameters[0];
		if (parameter === undefined || parameter.type === undefined || parameter.type.getText() !== "ts.Node") {
			return false;
		}
		if (guard_method.type === undefined) {
			return false;
		}
		return this.matches_guard_predicate(parameter, guard_method.type.getText());
	}
}
