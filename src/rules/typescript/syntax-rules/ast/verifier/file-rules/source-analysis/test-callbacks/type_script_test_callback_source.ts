import {
	TEST_CALLBACK_MISSING,
	TEST_CALLBACK_RESOLVED,
	TEST_CALLBACK_SHADOWED,
} from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/constants";
import { TypeScriptTestCallbackAssignments } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/test-callbacks/type_script_test_callback_assignments";
import type {
	CallableTestCallbackObjectDeclarationResolver,
	CallableTestCallbackObjectVisitor,
	CallableTestCallbackValueVisitor,
	TestCallbackAssignmentRequest,
} from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/test-callbacks/type_script_test_callback_source_types";
import type {
	TestCallbackDeclarationRequest,
	TestCallbackResolution,
} from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/types";
import type {
	CallableTestCallbackExpressionResolver,
	TestCallbackObjectScopeLookupContract,
} from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/types";
import { FoundCallbackValue } from "src/rules/typescript/syntax-rules/ast/verifier/found_callback_value";
import { FoundCallbackValue as MissingCallbackValue } from "src/rules/typescript/syntax-rules/ast/verifier/found_callback_value";
import type { CallbackValueStateContract } from "src/rules/typescript/syntax-rules/ast/verifier/type_script_test_callback_types";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _callback source_, _callback assignment lookup_. **/
export class TypeScriptTestCallbackSource {
	private readonly _source_file: ts.SourceFile;
	private readonly _callback_scopes: TestCallbackObjectScopeLookupContract;
	private readonly _resolve_expression: CallableTestCallbackExpressionResolver;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _object callback alias lookup_. **/
	private resolve_declaration(
		declaration: ts.VariableDeclaration,
		declaration_owner: string,
		declaration_site: ts.Node,
		prior_aliases: ReadonlySet<string>,
		declaration_visitor: CallableTestCallbackObjectVisitor,
	): boolean {
		const initializer = declaration.initializer;
		if (initializer !== undefined) {
			return this.resolve_initializer(initializer, declaration_owner, declaration, prior_aliases, declaration_visitor);
		}
		let object_resolved = false;
		const assignment_found = this.assigned_value(
			declaration_owner,
			declaration,
			declaration_site,
			(value: ts.Expression) => {
				object_resolved = this.resolve_initializer(
					value,
					declaration_owner,
					declaration,
					prior_aliases,
					declaration_visitor,
				);
			},
		);
		return assignment_found && object_resolved;
	}

	/** Responsibilities: _callback object initializer analysis_. **/
	private resolve_initializer(
		initializer: ts.Expression,
		initializer_owner: string,
		initializer_site: ts.Node,
		initializer_aliases: ReadonlySet<string>,
		initializer_visitor: CallableTestCallbackObjectVisitor,
	): boolean {
		const is_object_literal = this._typescript.expression_shape.object_literal_expression(initializer).visit(
			(object_literal) => {
				initializer_visitor(object_literal);
				return true;
			},
			() => false,
		);
		if (is_object_literal) {
			return true;
		}
		return this._typescript.syntax.identifier(initializer).visit(
			(identifier) => {
				const aliases = new Set([...initializer_aliases, initializer_owner]);
				return this.callback_object(identifier.text, initializer_site, aliases, initializer_visitor);
			},
			() => false,
		);
	}

	/** Responsibilities: _callback initializer analysis_. **/
	private initialized_declaration(
		initializer: ts.Expression,
		declaration: ts.VariableDeclaration,
		visited: Set<string>,
		callbacks: ts.FunctionLikeDeclaration[],
	): TestCallbackResolution {
		const result = this._resolve_expression({
			expression: initializer,
			location: declaration,
			visited,
			callbacks,
		});
		if (result === TEST_CALLBACK_RESOLVED) {
			return result;
		}
		return TEST_CALLBACK_SHADOWED;
	}

	/** Responsibilities: _latest callback assignment selection_. **/
	private append_assigned_value(request: TestCallbackAssignmentRequest): boolean {
		const assignments = new TypeScriptTestCallbackAssignments(
			{
				source_file: this._source_file,
				name: request.name,
				declaration: request.declaration,
				location: request.location,
				starting_scope: request.starting_scope,
				missing_value: () => new FoundCallbackValue<ts.Expression>(),
			},
			this._typescript,
		);
		if (assignments.collect_assignments() === 0) {
			return false;
		}
		return assignments.resolve_latest_value().visit(
			() => false,
			(value) => {
				request.value_visitor(value);
				return true;
			},
		);
	}

	/** Responsibilities: _callback assignment scope lookup_. **/
	private assignment_scope(scope_target: ts.VariableDeclaration): CallbackValueStateContract<ts.Node> {
		for (let lexical_scope: ts.Node | undefined = scope_target.parent; lexical_scope !== undefined; ) {
			if (this.is_assignment_scope(lexical_scope)) {
				return new FoundCallbackValue(lexical_scope);
			}
			lexical_scope = lexical_scope.parent;
		}
		return new MissingCallbackValue();
	}

	/** Responsibilities: _callback assignment scope classification_. **/
	private is_assignment_scope(scope: ts.Node): boolean {
		return this._typescript.statement.block(scope).visit(
			() => true,
			() =>
				this._typescript.syntax.source_file(scope).visit(
					() => true,
					() => false,
				),
		);
	}

	/** Responsibilities: _callback assignment analysis_. **/
	private assigned_declaration(request: TestCallbackDeclarationRequest): TestCallbackResolution {
		let result = TEST_CALLBACK_MISSING;
		const assignment_found = this.assigned_value(request.name, request.declaration, request.location, (value) => {
			result = this._resolve_expression({
				expression: value,
				location: value.parent ?? value,
				visited: request.visited,
				callbacks: request.callbacks,
			});
		});
		if (assignment_found && result === TEST_CALLBACK_RESOLVED) {
			return result;
		}
		return TEST_CALLBACK_SHADOWED;
	}

	/** Responsibilities: _callback source initialization_. **/
	public constructor(
		source_file: ts.SourceFile,
		callback_scopes: TestCallbackObjectScopeLookupContract,
		resolve_expression: CallableTestCallbackExpressionResolver,
		typescript: TypeScriptModuleAdapterDependencies,
	) {
		this._source_file = source_file;
		this._callback_scopes = callback_scopes;
		this._resolve_expression = resolve_expression;
		this._typescript = typescript;
	}

	/** Responsibilities: _callback assignment search_. **/
	public assigned_value(
		target_name: string,
		target_declaration: ts.VariableDeclaration,
		assignment_use_site: ts.Node,
		value_visitor: CallableTestCallbackValueVisitor,
	): boolean {
		return this.assignment_scope(target_declaration).visit(
			() => false,
			(starting_scope) =>
				this.append_assigned_value({
					name: target_name,
					declaration: target_declaration,
					location: assignment_use_site,
					starting_scope,
					value_visitor,
				}),
		);
	}

	/** Responsibilities: _callback declaration analysis_. **/
	public callback_declaration(request: TestCallbackDeclarationRequest): TestCallbackResolution {
		return this._typescript.syntax.identifier(request.declaration.name).visit(
			(name) => {
				if (name.text !== request.name) {
					return TEST_CALLBACK_MISSING;
				}
				const initializer = request.declaration.initializer;
				if (initializer !== undefined) {
					return this.initialized_declaration(initializer, request.declaration, request.visited, request.callbacks);
				}
				return this.assigned_declaration(request);
			},
			() => TEST_CALLBACK_MISSING,
		);
	}

	/** Responsibilities: _callback object alias lookup_. **/
	public callback_object(
		requested_owner: string,
		object_site: ts.Node,
		known_aliases: ReadonlySet<string>,
		object_visitor: CallableTestCallbackObjectVisitor,
	): boolean {
		const resolve_declaration: CallableTestCallbackObjectDeclarationResolver = (request) =>
			this.resolve_declaration(
				request.declaration,
				request.owner,
				request.use_site,
				request.known_aliases,
				request.visitor,
			);
		return this._callback_scopes.callback_object(
			requested_owner,
			object_site,
			known_aliases,
			object_visitor,
			resolve_declaration,
		);
	}
}
