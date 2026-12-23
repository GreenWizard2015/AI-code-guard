import {
	GLOBAL_THIS_IDENTIFIER,
	PROCESS_GLOBAL_IDENTIFIER,
} from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/constants";
import ts from "typescript";

import { TypeScriptImportedHelperBindingPathLookup } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/imported-helpers/process-analysis/type_script_imported_helper_binding_path_lookup";
import type {
	ImportedHelperLookupRequest,
	ScopeInitializerState,
} from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/imported-helpers/type_script_imported_helper_usage_types";
import type {
	ProcessAnalysisResultContract,
	ProcessValueAnalysisHostContract,
} from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/types";
import { FoundCallbackValue as FoundProcessAnalysisResult } from "src/rules/typescript/syntax-rules/ast/verifier/found_callback_value";
import { FoundCallbackValue as MissingProcessAnalysisResult } from "src/rules/typescript/syntax-rules/ast/verifier/found_callback_value";
import type {
	TypeScriptAstAdapterDependencies,
	TypeScriptAstCompilerDependencies,
	TypeScriptModuleAdapterDependencies,
} from "src/type_script_ast_compiler_operation_adapter_protocols";

/** Responsibilities: _lexical binding lookup_, _initializer resolution_. **/
export class TypeScriptImportedHelperScopeLookup {
	private readonly _host: ProcessValueAnalysisHostContract;
	private readonly _request: ImportedHelperLookupRequest;
	private readonly _binding_paths: TypeScriptImportedHelperBindingPathLookup;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;
	private readonly _compiler: TypeScriptAstCompilerDependencies;

	/** Responsibilities: _variable declaration binding_. **/
	private variable_statement_binds(statement: ts.VariableStatement): boolean {
		for (const declaration of statement.declarationList.declarations) {
			if (declaration.name.getStart() >= this._request.location.getStart()) {
				continue;
			}
			if (this._binding_paths.contains_binding(declaration.name)) {
				return true;
			}
		}
		return false;
	}

	/** Responsibilities: _assignment target matching_. **/
	private assignment_statement_binds(statement: ts.ExpressionStatement): boolean {
		return this._typescript.expression_construction.binary_expression(statement.expression).visit(
			(assignment) => {
				if (assignment.operatorToken.kind !== ts.SyntaxKind.EqualsToken) {
					return false;
				}
				return this._typescript.syntax.identifier(assignment.left).visit(
					(identifier) => identifier.text === this._request.name,
					() => false,
				);
			},
			() => false,
		);
	}

	/** Responsibilities: _destructured initializer resolution_. **/
	private declaration_initializer(declaration: ts.VariableDeclaration): ProcessAnalysisResultContract<ts.Expression> {
		const path = this._binding_paths.path_for_binding(declaration.name);
		const initializer = declaration.initializer;
		if (initializer === undefined) {
			return new MissingProcessAnalysisResult();
		}
		return path.visit(
			() => new MissingProcessAnalysisResult(),
			(path_segments) => this.path_initializer(initializer, path_segments),
		);
	}

	/** Responsibilities: _destructured path initializer_. **/
	private path_initializer(
		initializer: ts.Expression,
		path_segments: readonly string[],
	): ProcessAnalysisResultContract<ts.Expression> {
		let value: ProcessAnalysisResultContract<ts.Expression> = new FoundProcessAnalysisResult(initializer);
		let missing_path_fallback: ProcessAnalysisResultContract<ts.Expression> = new MissingProcessAnalysisResult();
		const is_process_path = path_segments.length === 1 && path_segments[0] === PROCESS_GLOBAL_IDENTIFIER;
		this._typescript.syntax.identifier(initializer).visit(
			(identifier) => {
				if (is_process_path && identifier.text === GLOBAL_THIS_IDENTIFIER) {
					missing_path_fallback = new FoundProcessAnalysisResult(
						this._compiler.factories.property_access_expression(identifier, PROCESS_GLOBAL_IDENTIFIER),
					);
				}
			},
			() => undefined,
		);
		for (const key of path_segments) {
			value = value.flat_map((current) => this.path_segment_value(current, key, missing_path_fallback));
		}
		return value;
	}

	/** Responsibilities: _single path segment lookup_. **/
	private path_segment_value(
		current: ts.Expression,
		key: string,
		fallback: ProcessAnalysisResultContract<ts.Expression>,
	): ProcessAnalysisResultContract<ts.Expression> {
		const property = this._host.object_property(current, key, this._request.location, this._request.visited);
		return property.visit(
			() => fallback,
			(value) => new FoundProcessAnalysisResult(value),
		);
	}

	/** Responsibilities: _variable scope initializer_. **/
	private variable_scope_initializer(
		initializer_statement: ts.VariableStatement,
		incoming_state: ScopeInitializerState,
	): ScopeInitializerState {
		let current_state = incoming_state;
		for (const declaration of initializer_statement.declarationList.declarations) {
			if (declaration.name.getStart() >= this._request.location.getStart()) {
				continue;
			}
			if (this._binding_paths.contains_binding(declaration.name)) {
				current_state = { binds_name: true, value: this.declaration_initializer(declaration) };
			}
		}
		return current_state;
	}

	/** Responsibilities: _assignment scope state_. **/
	private assignment_scope_state(
		state_assignment: ts.BinaryExpression,
		previous_state: ScopeInitializerState,
	): ScopeInitializerState {
		if (state_assignment.operatorToken.kind !== ts.SyntaxKind.EqualsToken) {
			return previous_state;
		}
		return this._typescript.syntax.identifier(state_assignment.left).visit(
			(identifier) => {
				if (identifier.text !== this._request.name) {
					return previous_state;
				}
				return { binds_name: true, value: new FoundProcessAnalysisResult(state_assignment.right) };
			},
			() => previous_state,
		);
	}

	/** Responsibilities: _scope statement selection_. **/
	private scope_statements(candidate_scope: ts.Node): readonly ts.Statement[] {
		return this._typescript.statement.block(candidate_scope).visit<readonly ts.Statement[]>(
			(block) => block.statements,
			() =>
				this._typescript.syntax.source_file(candidate_scope).visit<readonly ts.Statement[]>(
					(source_file) => source_file.statements,
					() => [],
				),
		);
	}

	/** Responsibilities: _latest scope state_. **/
	private latest_scope_state(initializer_scope: ts.Node): ScopeInitializerState {
		let state: ScopeInitializerState = {
			value: new MissingProcessAnalysisResult(),
			binds_name: false,
		};
		for (const statement of this.scope_statements(initializer_scope)) {
			if (statement.getStart() >= this._request.location.getStart()) {
				continue;
			}
			state = this._typescript.member_declaration.variable_statement(statement).visit(
				(variable_statement) => this.variable_scope_initializer(variable_statement, state),
				() =>
					this._typescript.expression_shape.expression_statement(statement).visit(
						(expression_statement) =>
							this._typescript.expression_construction.binary_expression(expression_statement.expression).visit(
								(assignment) => this.assignment_scope_state(assignment, state),
								() => state,
							),
						() => state,
					),
			);
		}
		return state;
	}

	/** Responsibilities: _latest scope initializer lookup_. **/
	private scope_initializer(initializer_scope: ts.Node): ProcessAnalysisResultContract<ts.Expression> {
		const state = this.latest_scope_state(initializer_scope);
		if (!state.binds_name) {
			return new MissingProcessAnalysisResult();
		}
		return state.value;
	}

	/** Responsibilities: _scope lookup initialization_. **/
	public constructor(
		host: ProcessValueAnalysisHostContract,
		request: ImportedHelperLookupRequest,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._host = host;
		this._request = request;
		this._typescript = ast_adapters.typescript;
		this._compiler = ast_adapters.compiler;
		this._binding_paths = new TypeScriptImportedHelperBindingPathLookup(request.name, ast_adapters.typescript);
	}

	/** Responsibilities: _scope statement binding_. **/
	public binds_name(candidate_scope: ts.Node): boolean {
		for (const statement of this.scope_statements(candidate_scope)) {
			if (statement.getStart() >= this._request.location.getStart()) {
				continue;
			}
			const binds_name = this._typescript.member_declaration.variable_statement(statement).visit(
				(variable_statement) => this.variable_statement_binds(variable_statement),
				() =>
					this._typescript.expression_shape.expression_statement(statement).visit(
						(expression_statement) => this.assignment_statement_binds(expression_statement),
						() => false,
					),
			);
			if (binds_name) {
				return true;
			}
		}
		return false;
	}

	/** Responsibilities: _enclosing scope initializer resolution_. **/
	public initializer(): ProcessAnalysisResultContract<ts.Expression> {
		let scope: ts.Node | undefined = this._request.location.parent;
		while (scope !== undefined) {
			if (this.binds_name(scope)) {
				return this.scope_initializer(scope);
			}
			const is_source_file = this._typescript.syntax.source_file(scope).visit(
				() => true,
				() => false,
			);
			if (is_source_file) {
				break;
			}
			scope = scope.parent;
		}
		return new MissingProcessAnalysisResult();
	}
}
