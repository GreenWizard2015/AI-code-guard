import type {
	AssignmentBoundaryRequest,
	AssignmentLookupRequest,
	AssignmentNameRequest,
	AssignmentRecordingRequest,
	AssignmentSearchState,
	AssignmentTraversalRequest,
	BlockRedeclarationRequest,
	TypeScriptStringAliasExpressionResolverContract,
} from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/type_script_string_literal_alias_resolution_types";
import type { TypeScriptStringAliasResolution } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/types";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import ts from "typescript";

/** Responsibilities: _string alias assignment history_, _declaration scope lookup_. **/
export class TypeScriptStringAliasAssignmentHistory {
	private readonly _source_file: ts.SourceFile;
	private readonly _expression_resolver: TypeScriptStringAliasExpressionResolverContract;
	private readonly _search_state: AssignmentSearchState;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _block variable shadowing_. **/
	private block_redeclares(request: BlockRedeclarationRequest): boolean {
		for (const statement of request.block.statements) {
			const redeclares = this._typescript.member_declaration.variable_statement(statement).visit(
				(variable_statement) =>
					variable_statement.declarationList.declarations.some((declaration) =>
						this._typescript.syntax.identifier(declaration.name).visit(
							(identifier) => identifier.text === request.name,
							() => false,
						),
					),
				() => false,
			);
			if (redeclares) {
				return true;
			}
		}
		return false;
	}

	/** Responsibilities: _assignment traversal boundaries_. **/
	private skip_assignment_children(request: AssignmentBoundaryRequest): boolean {
		if (request.node === request.scope) {
			return false;
		}
		const is_function = this._typescript.callable_declaration.function_like(request.node).visit(
			() => true,
			() => false,
		);
		if (is_function) {
			return true;
		}
		return this._typescript.statement.block(request.node).visit(
			(block) => this.block_redeclares({ block, name: request.name }),
			() => false,
		);
	}

	/** Responsibilities: _assignment binding matching_. **/
	private matches_assignment_name(request: AssignmentNameRequest): boolean {
		if (request.node.operatorToken.kind !== ts.SyntaxKind.EqualsToken) {
			return false;
		}
		return this._typescript.syntax.identifier(request.node.left).visit(
			(identifier) => identifier.text === request.name,
			() => false,
		);
	}

	/** Responsibilities: _assignment candidate selection_. **/
	private select_assignment(request: AssignmentTraversalRequest): void {
		this._typescript.expression_construction.binary_expression(request.node).visit(
			(binary) => {
				const assignment = { node: binary, name: request.lookup.name };
				if (!this.matches_assignment_name(assignment)) {
					return;
				}
				const position = binary.getStart(this._source_file);
				const after_declaration = position > request.declaration_position;
				const before_use = position < request.use_position;
				const later_assignment = position > this._search_state.latest_position;
				if (after_declaration && before_use && later_assignment) {
					this.record_assignment({ node: binary, lookup: request.lookup, position });
				}
			},
			() => undefined,
		);
	}

	/** Responsibilities: _latest alias assignment recording_. **/
	private record_assignment(request: AssignmentRecordingRequest): void {
		this._search_state.latest_position = request.position;
		const value = this._expression_resolver.resolve_expression({
			expression: request.node.right,
			expression_site: request.lookup.declaration,
			visited: request.lookup.visited,
		});
		this._search_state.resolution = { found: true, value };
	}

	/** Responsibilities: _assignment candidate traversal_. **/
	private visit_assignment(request: AssignmentTraversalRequest): void {
		const boundary = { node: request.node, scope: request.lookup.scope, name: request.lookup.name };
		if (this.skip_assignment_children(boundary)) {
			return;
		}
		this.select_assignment(request);
		this._typescript.traversal.for_each_child(request.node, (child) =>
			this.visit_assignment({ ...request, node: child }),
		);
	}

	/** Responsibilities: _assignment resolver state_. **/
	public constructor(
		source_file: ts.SourceFile,
		expression_resolver: TypeScriptStringAliasExpressionResolverContract,
		typescript: TypeScriptModuleAdapterDependencies,
	) {
		this._source_file = source_file;
		this._expression_resolver = expression_resolver;
		this._typescript = typescript;
		this._search_state = {
			latest_position: -1,
			resolution: { found: false, value: "" },
		};
	}

	/** Responsibilities: _declaration lexical scope_. **/
	public scope_for_declaration(declaration: ts.VariableDeclaration): ts.Node {
		let scope: ts.Node = declaration.parent;
		while (true) {
			const is_scope = this._typescript.statement.block(scope).visit(
				() => true,
				() =>
					this._typescript.syntax.source_file(scope).visit(
						() => true,
						() => false,
					),
			);
			if (is_scope) {
				break;
			}
			if (scope.parent === undefined) {
				return this._source_file;
			}
			scope = scope.parent;
		}
		return scope;
	}

	/** Responsibilities: _latest prior assignment_. **/
	public value_at_site(request: AssignmentLookupRequest): TypeScriptStringAliasResolution {
		this._search_state.latest_position = -1;
		this._search_state.resolution = { found: false, value: "" };
		this.visit_assignment({
			node: request.scope,
			lookup: request,
			use_position: request.assignment_site.getStart(this._source_file),
			declaration_position: request.declaration.getStart(this._source_file),
		});
		return this._search_state.resolution;
	}
}

export { TypeScriptStringAliasAssignmentHistory as TypeScriptStringAliasAssignmentResolver };
