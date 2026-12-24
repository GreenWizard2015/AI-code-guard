import type { GlobalProcessIdentityLookup } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/imported-helpers/process-analysis/type_script_global_process_argument_analysis_types";
import type { IdentityFunctionQuery } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/imported-helpers/type_script_imported_helper_process_value_types";
import type { ProcessValueAnalysisHostContract } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/types";
import type { ProcessAnalysisResultContract } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/types";
import { FoundCallbackValue as FoundProcessAnalysisResult } from "src/rules/typescript/syntax-rules/ast/verifier/found_callback_value";
import { FoundCallbackValue as MissingProcessAnalysisResult } from "src/rules/typescript/syntax-rules/ast/verifier/found_callback_value";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _identity helper resolution_, _callback parameter mapping_. **/
export class TypeScriptIdentityHelperAnalysis implements GlobalProcessIdentityLookup {
	private readonly _host: ProcessValueAnalysisHostContract;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _preceding identity declaration match_. **/
	private preceding_identity_declaration(statement: ts.Statement, declaration_query: IdentityFunctionQuery): boolean {
		return this._typescript.callable_declaration.function_declaration(statement).visit(
			(declaration) => {
				const name = declaration.name;
				if (name === undefined) {
					return false;
				}
				const same_name = name.text === declaration_query.name;
				const precedes_use = declaration.getStart() < declaration_query.location.getStart();
				return same_name && precedes_use;
			},
			() => false,
		);
	}

	/** Responsibilities: _local identity declaration lookup_. **/
	private identity_declaration(
		statements: readonly ts.Statement[],
		query: IdentityFunctionQuery,
	): ProcessAnalysisResultContract<ts.FunctionLikeDeclaration> {
		for (const statement of statements) {
			const is_preceding_declaration = this.preceding_identity_declaration(statement, query);
			if (!is_preceding_declaration) {
				continue;
			}
			return this._typescript.callable_declaration.function_declaration(statement).visit(
				(declaration) => new FoundProcessAnalysisResult<ts.FunctionLikeDeclaration>(declaration),
				() => new MissingProcessAnalysisResult<ts.FunctionLikeDeclaration>(),
			);
		}
		return new MissingProcessAnalysisResult<ts.FunctionLikeDeclaration>();
	}

	/** Responsibilities: _lexical identity declaration lookup_. **/
	private scope_identity_declaration(
		scope: ts.Node,
		query: IdentityFunctionQuery,
	): ProcessAnalysisResultContract<ts.FunctionLikeDeclaration> {
		return this._typescript.statement.block(scope).visit(
			(block) => this.identity_declaration(block.statements, query),
			() =>
				this._typescript.syntax.source_file(scope).visit(
					(source_file) => this.identity_declaration(source_file.statements, query),
					() => new MissingProcessAnalysisResult<ts.FunctionLikeDeclaration>(),
				),
		);
	}

	/** Responsibilities: _lexical identity search boundary_. **/
	private is_root_scope(scope: ts.Node): boolean {
		return this._typescript.syntax.source_file(scope).visit(
			() => true,
			() => false,
		);
	}

	/** Responsibilities: _lexical identity function lookup_. **/
	private local_identity_function(
		scope_query: IdentityFunctionQuery,
	): ProcessAnalysisResultContract<ts.FunctionLikeDeclaration> {
		let scope = scope_query.location.parent;
		while (scope !== undefined) {
			const declaration = this.scope_identity_declaration(scope, scope_query);
			const found = declaration.visit(
				() => false,
				() => true,
			);
			if (found) {
				return declaration;
			}
			if (this.is_root_scope(scope)) {
				break;
			}
			scope = scope.parent;
		}
		return new MissingProcessAnalysisResult<ts.FunctionLikeDeclaration>();
	}

	/** Responsibilities: _variable identity function lookup_. **/
	private variable_identity_function(
		initializer_query: IdentityFunctionQuery,
	): ProcessAnalysisResultContract<ts.FunctionLikeDeclaration> {
		const initializer = this._host.variable_initializer(initializer_query.name, initializer_query.location, new Set());
		return initializer.visit(
			() => new MissingProcessAnalysisResult(),
			(expression) => {
				return this._typescript.expression_construction.arrow_function(expression).visit(
					(arrow_function) => new FoundProcessAnalysisResult<ts.FunctionLikeDeclaration>(arrow_function),
					() =>
						this._typescript.callable_declaration.function_expression(expression).visit(
							(function_expression) => new FoundProcessAnalysisResult<ts.FunctionLikeDeclaration>(function_expression),
							() => new MissingProcessAnalysisResult<ts.FunctionLikeDeclaration>(),
						),
				);
			},
		);
	}

	/** Responsibilities: _arrow expression identity result_. **/
	private arrow_returned_identifier(arrow_callback: ts.FunctionLikeDeclaration): ProcessAnalysisResultContract<string> {
		return this._typescript.expression_construction.arrow_function(arrow_callback).visit(
			(arrow_function) =>
				this._typescript.syntax.identifier(arrow_function.body).visit(
					(identifier) => new FoundProcessAnalysisResult(identifier.text),
					() => new MissingProcessAnalysisResult(),
				),
			() => new MissingProcessAnalysisResult(),
		);
	}

	/** Responsibilities: _block return identity_. **/
	private block_returned_identifier(block_callback: ts.FunctionLikeDeclaration): ProcessAnalysisResultContract<string> {
		const body = block_callback.body;
		if (body === undefined) {
			return new MissingProcessAnalysisResult();
		}
		return this._typescript.statement.block(body).visit(
			(block) => {
				const returned_names = new Set<string>();
				this.append_returned_identifiers(block, block, returned_names);
				if (returned_names.size !== 1) {
					return new MissingProcessAnalysisResult();
				}
				const returned_name = returned_names.values().next();
				if (returned_name.done) {
					return new MissingProcessAnalysisResult();
				}
				return new FoundProcessAnalysisResult(returned_name.value);
			},
			() => new MissingProcessAnalysisResult(),
		);
	}

	/** Responsibilities: _identity parameter lookup_. **/
	private returned_identifier(identity_callback: ts.FunctionLikeDeclaration): ProcessAnalysisResultContract<string> {
		const arrow_result = this.arrow_returned_identifier(identity_callback);
		return arrow_result.visit(
			() => this.block_returned_identifier(identity_callback),
			() => arrow_result,
		);
	}

	/** Responsibilities: _identity return traversal_. **/
	private append_returned_identifiers(node: ts.Node, body: ts.Block, names: Set<string>): void {
		const is_nested_function = this._typescript.callable_declaration.function_like(node).visit(
			() => node !== body,
			() => false,
		);
		if (is_nested_function) {
			return;
		}
		this.identifier_return(node).visit(
			() => undefined,
			(identifier) => names.add(identifier.text),
		);
		this._typescript.traversal.for_each_child(node, (child) => this.append_returned_identifiers(child, body, names));
	}

	/** Responsibilities: _identifier return classification_. **/
	private identifier_return(node: ts.Node): ProcessAnalysisResultContract<ts.Identifier> {
		return this._typescript.statement.return_statement(node).visit(
			(return_statement) => {
				const expression = return_statement.expression;
				if (expression === undefined) {
					return new MissingProcessAnalysisResult<ts.Identifier>();
				}
				return this._typescript.syntax.identifier(expression).visit(
					(identifier) => new FoundProcessAnalysisResult(identifier),
					() => new MissingProcessAnalysisResult<ts.Identifier>(),
				);
			},
			() => new MissingProcessAnalysisResult<ts.Identifier>(),
		);
	}

	/** Responsibilities: _callback argument resolution_. **/
	private callback_argument(
		call: ts.CallExpression,
		callback_function: ts.FunctionLikeDeclaration,
	): ProcessAnalysisResultContract<ts.Expression> {
		return this.returned_identifier(callback_function).flat_map((returned_name) => {
			const parameter_index = callback_function.parameters.findIndex((parameter) => {
				return this._typescript.syntax.identifier(parameter.name).visit(
					(identifier) => identifier.text === returned_name,
					() => false,
				);
			});
			if (parameter_index < 0) {
				return new MissingProcessAnalysisResult();
			}
			const argument = call.arguments[parameter_index];
			if (argument === undefined) {
				return new MissingProcessAnalysisResult();
			}
			return new FoundProcessAnalysisResult(argument);
		});
	}

	/** Responsibilities: _inline callback classification_. **/
	private inline_callback(expression: ts.Expression): ProcessAnalysisResultContract<ts.FunctionLikeDeclaration> {
		return this._typescript.expression_construction.arrow_function(expression).visit(
			(arrow_function) => new FoundProcessAnalysisResult<ts.FunctionLikeDeclaration>(arrow_function),
			() =>
				this._typescript.callable_declaration.function_expression(expression).visit(
					(function_expression) => new FoundProcessAnalysisResult<ts.FunctionLikeDeclaration>(function_expression),
					() => new MissingProcessAnalysisResult<ts.FunctionLikeDeclaration>(),
				),
		);
	}

	/** Responsibilities: _identity analysis initialization_. **/
	public constructor(host: ProcessValueAnalysisHostContract, typescript: TypeScriptModuleAdapterDependencies) {
		this._host = host;
		this._typescript = typescript;
	}

	/** Responsibilities: _identity helper argument lookup_. **/
	public identity_argument(call: ts.CallExpression, location: ts.Node): ProcessAnalysisResultContract<ts.Expression> {
		const expression = call.expression;
		return this._typescript.syntax.identifier(expression).visit(
			(identifier) => {
				const identity_query = { name: identifier.text, location };
				return this.local_identity_function(identity_query).visit(
					() =>
						this.variable_identity_function(identity_query).flat_map((callback_function) =>
							this.callback_argument(call, callback_function),
						),
					(callback_function) => this.callback_argument(call, callback_function),
				);
			},
			() =>
				this.inline_callback(expression).visit(
					() => new MissingProcessAnalysisResult(),
					(callback) => this.callback_argument(call, callback),
				),
		);
	}
}
