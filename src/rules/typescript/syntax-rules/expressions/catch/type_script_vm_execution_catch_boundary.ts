import { VM_RUN_IN_CONTEXT_NAME } from "src/parser/internals/constants";
import { TypeScriptVmFailureResponse } from "src/rules/typescript/syntax-rules/expressions/catch/type_script_vm_failure_response";
import type {
	TypeScriptAstAdapterDependencies,
	TypeScriptModuleAdapterDependencies,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type { TypeScriptAstControlStatementAdapterProtocol } from "src/type_script_ast_statement_adapter_protocols";
import ts from "typescript";

/** Responsibilities: _VM runtime boundary_, _failure result conversion_. **/
export class TypeScriptVmExecutionCatchBoundary {
	private readonly _clause: ts.CatchClause;
	private readonly _handler: ts.Block;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _control_statements: TypeScriptAstControlStatementAdapterProtocol;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;
	private readonly _failure_response: TypeScriptVmFailureResponse;

	/** Responsibilities: _VM import binding classification_. **/
	private is_vm_import(import_statement: ts.Statement): boolean {
		return this._typescript.module_import.import_declaration(import_statement).visit(
			(declaration) =>
				this._typescript.syntax.string_literal(declaration.moduleSpecifier).visit(
					(module_specifier) => {
						if (module_specifier.text !== "node:vm" || declaration.importClause === undefined) {
							return false;
						}
						const bindings = declaration.importClause.namedBindings;
						if (bindings === undefined) {
							return false;
						}
						return this._typescript.module_import.named_imports(bindings).visit(
							(named_imports) =>
								named_imports.elements.some((element) => element.name.text === VM_RUN_IN_CONTEXT_NAME),
							() => false,
						);
					},
					() => false,
				),
			() => false,
		);
	}

	/** Responsibilities: _VM call classification_. **/
	private vm_call_statement(statement: ts.Statement): boolean {
		if (!this._control_statements.is_expression_statement(statement)) {
			return false;
		}
		const expression = statement.expression;
		const call_candidate = this._typescript.expression_construction.binary_expression(expression).visit(
			(binary_expression) => {
				if (binary_expression.operatorToken.kind === ts.SyntaxKind.EqualsToken) {
					return binary_expression.right;
				}
				return expression;
			},
			() => expression,
		);
		return this._typescript.expression_construction.call_expression(call_candidate).visit(
			(call) =>
				this._expression_shape.is_identifier(call.expression) &&
				call.expression.text === VM_RUN_IN_CONTEXT_NAME,
			() => false,
		);
	}

	/** Responsibilities: _VM catch state_. **/
	public constructor(clause: ts.CatchClause, ast_adapters: TypeScriptAstAdapterDependencies) {
		this._expression_shape = ast_adapters.expressions.shape;
		this._control_statements = ast_adapters.statements.control;
		this._typescript = ast_adapters.typescript;
		this._failure_response = new TypeScriptVmFailureResponse(clause, ast_adapters);
		this._clause = clause;
		this._handler = clause.block;
	}

	/** Responsibilities: _VM runtime import lookup_. **/
	public imports_vm_runtime(): boolean {
		for (const statement of this._clause.getSourceFile().statements) {
			if (this.is_vm_import(statement)) {
				return true;
			}
		}
		return false;
	}

	/** Responsibilities: _VM call classification_. **/
	public vm_call(): boolean {
		const parent = this._clause.parent;
		if (!this._control_statements.is_try_statement(parent)) {
			return false;
		}
		if (parent.tryBlock.statements.length !== 1) {
			return false;
		}
		for (const statement of parent.tryBlock.statements) {
			return this.vm_call_statement(statement);
		}
		return false;
	}

	/** Responsibilities: _VM error storage classification_. **/
	public stores_failure(): boolean {
		if (this._handler.statements.length !== 1) {
			return false;
		}
		for (const statement of this._handler.statements) {
			return this._failure_response.stores_failure(statement);
		}
		return false;
	}

	/** Responsibilities: _VM failure result classification_. **/
	public returns_failure(): boolean {
		if (this._handler.statements.length !== 1) {
			return false;
		}
		for (const statement of this._handler.statements) {
			return this._failure_response.returns_failure(statement);
		}
		return false;
	}
}
