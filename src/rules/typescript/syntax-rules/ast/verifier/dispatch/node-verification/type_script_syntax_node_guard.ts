import { ADAPTER_PROTOCOL_SUFFIX } from "src/constants";
import type {
	TypeScriptApiAliasesAdapterProtocol,
	TypeScriptSyntaxNodeGuardContract,
} from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/node-verification/types";
import { ExternalAstAdapterDelegateAnalysis } from "src/rules/typescript/syntax-rules/types/external_ast_adapter_delegate_analysis";
import { ExternalAstBoundaryStructureAnalysis } from "src/rules/typescript/syntax-rules/types/external_ast_boundary_structure_analysis";
import type {
	TypeScriptAstAdapterDependencies,
	TypeScriptModuleAdapterDependencies,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type { TypeScriptAstControlStatementAdapterProtocol } from "src/type_script_ast_statement_adapter_protocols";
import ts from "typescript";

/** Responsibilities: _type guard candidate selection_, _adapter delegation recognition_. **/
export class TypeScriptSyntaxNodeGuard implements TypeScriptSyntaxNodeGuardContract {
	private readonly _control: TypeScriptAstControlStatementAdapterProtocol;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _api_aliases: TypeScriptApiAliasesAdapterProtocol;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;
	private readonly _candidate_kinds: ReadonlySet<ts.SyntaxKind>;
	private readonly _external_ast_protocols: ExternalAstBoundaryStructureAnalysis;
	private readonly _external_ast_delegates: ExternalAstAdapterDelegateAnalysis;

	/** Responsibilities: _AdapterProtocol implementation detection_. **/
	private implements_protocol(owner: ts.Node): boolean {
		return this._typescript.declaration_structure.class_like(owner).visit(
			(class_node) => {
				if (class_node.heritageClauses === undefined) {
					return false;
				}
				for (const clause of class_node.heritageClauses) {
					if (clause.token !== ts.SyntaxKind.ImplementsKeyword) {
						continue;
					}
					for (const implemented_type of clause.types) {
						if (implemented_type.expression.getText().endsWith(ADAPTER_PROTOCOL_SUFFIX)) {
							return true;
						}
					}
				}
				return false;
			},
			() => false,
		);
	}

	/** Responsibilities: _parameter forwarding verification_. **/
	private forwards_parameter(parameter: ts.ParameterDeclaration, argument: ts.Expression): boolean {
		return this._typescript.syntax.identifier(parameter.name).visit(
			(parameter_name) =>
				this._typescript.syntax.identifier(argument).visit(
					(argument_name) => argument_name.text === parameter_name.text,
					() => false,
				),
			() => false,
		);
	}

	/** Responsibilities: _parameter forwarding verification_. **/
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
			if (!this.forwards_parameter(parameter, argument)) {
				return false;
			}
		}
		return true;
	}

	/** Responsibilities: _TypeScript API method normalization_. **/
	private api_name(name: ts.PropertyName): string {
		return this._typescript.syntax.identifier(name).visit(
			(identifier) => {
				const words = identifier.text.split("_");
				const first_word = words.shift();
				if (first_word === undefined) {
					return "";
				}
				let result = first_word;
				for (const word of words) {
					result += `${word.slice(0, 1).toUpperCase()}${word.slice(1)}`;
				}
				return this._api_aliases.canonical_name(result);
			},
			() => "",
		);
	}

	/** Responsibilities: _delegated TypeScript API matching_. **/
	private api_call_matches(method: ts.MethodDeclaration, delegated_call: ts.CallExpression): boolean {
		return this._typescript.expression_shape.property_access_expression(delegated_call.expression).visit(
			(property) =>
				this._typescript.syntax.identifier(property.expression).visit(
					(receiver) => {
						if (receiver.text !== "ts") {
							return false;
						}
						if (!this.forwards_parameters(method.parameters, delegated_call.arguments)) {
							return false;
						}
						return this._api_aliases.matches(property.name.text, this.api_name(method.name));
					},
					() => false,
				),
			() => false,
		);
	}

	/** Responsibilities: _thin adapter return recognition_. **/
	private return_matches(method: ts.MethodDeclaration, statement: ts.Statement): boolean {
		if (!this._control.is_return_statement(statement)) {
			return false;
		}
		const expression = statement.expression;
		if (expression === undefined) {
			return false;
		}
		if (!this._expression_shape.is_call_expression(expression)) {
			return false;
		}
		return this.api_call_matches(method, expression);
	}

	/** Responsibilities: _thin AdapterProtocol delegation recognition_. **/
	private thin_adapter(method: ts.Node): boolean {
		return this._typescript.callable_declaration.method_declaration(method).visit(
			(method_declaration) => {
				if (!this.implements_protocol(method_declaration.parent)) {
					return false;
				}
				const body = method_declaration.body;
				if (body === undefined || body.statements.length !== 1) {
					return false;
				}
				for (const statement of body.statements) {
					return this.return_matches(method_declaration, statement);
				}
				return false;
			},
			() => false,
		);
	}

	/** Responsibilities: _AST adapter dependencies_. **/
	public constructor(ast_adapters: TypeScriptAstAdapterDependencies, api_aliases: TypeScriptApiAliasesAdapterProtocol) {
		this._control = ast_adapters.statements.control;
		this._expression_shape = ast_adapters.expressions.shape;
		this._api_aliases = api_aliases;
		this._typescript = ast_adapters.typescript;
		this._external_ast_protocols = new ExternalAstBoundaryStructureAnalysis(ast_adapters);
		this._external_ast_delegates = new ExternalAstAdapterDelegateAnalysis(ast_adapters);
		this._candidate_kinds = new Set([
			ts.SyntaxKind.GetAccessor,
			ts.SyntaxKind.SetAccessor,
			ts.SyntaxKind.Constructor,
			ts.SyntaxKind.MethodDeclaration,
			ts.SyntaxKind.FunctionDeclaration,
			ts.SyntaxKind.ArrowFunction,
			ts.SyntaxKind.FunctionExpression,
			ts.SyntaxKind.MethodSignature,
			ts.SyntaxKind.CallSignature,
			ts.SyntaxKind.FunctionType,
			ts.SyntaxKind.JSDocSignature,
			ts.SyntaxKind.ConstructSignature,
			ts.SyntaxKind.JSDocFunctionType,
			ts.SyntaxKind.ConstructorType,
		]);
	}

	/** Responsibilities: _type predicate rule selection_. **/
	public candidate(candidate_node: ts.Node): boolean {
		if (!this._candidate_kinds.has(candidate_node.kind)) {
			return false;
		}
		return this._typescript.callable_declaration.function_like(candidate_node).visit(
			(callable) => {
				const predicate = callable.type;
				return predicate !== undefined && predicate.kind === ts.SyntaxKind.TypePredicate;
			},
			() =>
				this._typescript.callable_declaration.function_type_node(candidate_node).visit(
					(function_type) => function_type.type.kind === ts.SyntaxKind.TypePredicate,
					() => false,
				),
		);
	}

	/** Responsibilities: _type predicate rule selection_. **/
	public matches(candidate_node: ts.Node): boolean {
		if (this._external_ast_protocols.guard_protocol_member(candidate_node)) {
			return false;
		}
		const source_uses_typescript = this._external_ast_protocols.imports_typescript(candidate_node.getSourceFile());
		if (this._external_ast_delegates.ast_guard_delegate(candidate_node, source_uses_typescript)) {
			return false;
		}
		return !this.thin_adapter(candidate_node);
	}
}
