import { JestAsyncObservationFlow } from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/async/jest_async_observation_flow";
import { JestExecutionRegion } from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/async/jest_execution_region";
import type { JestAsyncAdapters } from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/async/types";
import type { JestBindingIndexContract } from "src/testing_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _promise declaration_, _completion observation context_. **/
export class JestAsyncResultObservation {
	private readonly _declaration: ts.VariableDeclaration;
	private readonly _body: ts.Block;
	private readonly _bindings: JestBindingIndexContract;
	private readonly _declaration_index: number;
	private readonly _adapter_dependencies: JestAsyncAdapters;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _flow: JestAsyncObservationFlow;

	/** Responsibilities: _async result declaration reference_. **/
	private declaration_reference(reference_candidate: ts.Node): boolean {
		if (!this._expression_shape.is_identifier(reference_candidate)) {
			return false;
		}
		if (reference_candidate === this._declaration.name) {
			return false;
		}
		const expected_declaration = new Set<ts.Declaration>([this._declaration]);
		return this._bindings.binding_is(reference_candidate, expected_declaration);
	}

	/** Responsibilities: _unconditional async-result observation_. **/
	private valid_observation(observation: ts.Node): boolean {
		const awaited = this._flow.awaited(observation);
		const returned = this._flow.returned(observation);
		if (!awaited && !returned) {
			return false;
		}
		const observation_index = this._flow.statement_index(observation, returned);
		if (observation_index < 0) {
			return false;
		}
		const statement = this._body.statements[observation_index];
		if (statement === undefined) {
			return false;
		}
		return !awaited || !this._flow.conditional_await(observation, statement);
	}

	/** Responsibilities: _promise observation context initialization_. **/
	public constructor(
		declaration: ts.VariableDeclaration,
		body: ts.Block,
		callback: ts.FunctionLikeDeclaration,
		bindings: JestBindingIndexContract,
		ast: JestAsyncAdapters,
	) {
		this._declaration = declaration;
		this._body = body;
		this._bindings = bindings;
		this._adapter_dependencies = ast;
		this._expression_shape = ast.expressions.shape;
		const statement = declaration.parent.parent;
		let declaration_index = -1;
		if (ast.declarations.members.is_variable_statement(statement)) {
			declaration_index = body.statements.indexOf(statement);
		}
		this._declaration_index = declaration_index;
		this._flow = new JestAsyncObservationFlow(body, callback, declaration_index, ast);
	}

	/** Responsibilities: _promise binding observation_. **/
	public observes(reference_candidate: ts.Node): boolean {
		if (!this.declaration_reference(reference_candidate)) {
			return false;
		}
		return this.valid_observation(reference_candidate);
	}

	/** Responsibilities: _promise completion analysis_. **/
	public completed(): boolean {
		if (this._declaration_index < 0) {
			return false;
		}
		let result = false;
		const region = new JestExecutionRegion(
			this._body,
			(node) => {
				if (this.observes(node)) {
					result = true;
				}
			},
			this._adapter_dependencies,
		);
		region.visit();
		return result;
	}
}
