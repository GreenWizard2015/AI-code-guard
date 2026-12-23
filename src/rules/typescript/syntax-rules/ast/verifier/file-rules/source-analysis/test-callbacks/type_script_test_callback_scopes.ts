import { TEST_CALLBACK_MISSING } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/constants";
import type {
	CallableTestCallbackDeclarationResolver,
	CallableTestCallbackObjectDeclarationResolver,
	CallableTestCallbackObjectVisitor,
	CallableTestCallbackScopeVisitor,
	CallbackNameLookupRequest,
	CallbackObjectScopeRequest,
	CallbackScopeRequest,
} from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/test-callbacks/type_script_test_callback_source_types";
import type { TestCallbackResolution } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/types";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _callback lexical scope_, _callback object scope_. **/
export class TypeScriptTestCallbackScopes {
	private readonly _source_file: ts.SourceFile;
	private readonly _requests: CallbackNameLookupRequest[];
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _scope declaration inventory_. **/
	private scope_declarations(statements: readonly ts.Statement[]): ts.VariableDeclaration[] {
		const reversed_statements = [...statements];
		reversed_statements.reverse();
		const declarations: ts.VariableDeclaration[] = [];
		for (const statement of reversed_statements) {
			this._typescript.member_declaration.variable_statement(statement).visit(
				(variable_statement) => declarations.push(...variable_statement.declarationList.declarations),
				() => undefined,
			);
		}
		declarations.reverse();
		return declarations;
	}

	/** Responsibilities: _scope statement inventory_. **/
	private scope_statements(request: CallbackScopeRequest): readonly ts.Statement[] {
		const { node } = request;
		return this._typescript.statement.block(node).visit<readonly ts.Statement[]>(
			(block) => block.statements,
			() =>
				this._typescript.syntax.source_file(node).visit<readonly ts.Statement[]>(
					(source_file) => source_file.statements,
					() => [],
				),
		);
	}

	/** Responsibilities: _callback object declaration lookup_. **/
	private scope_object(request: CallbackObjectScopeRequest): boolean {
		const { node, object_site, requested_owner, known_aliases, object_visitor, resolve_declaration } = request;
		const statements = this.scope_statements({ node });
		if (statements.length === 0) {
			return false;
		}
		for (const declaration of this.scope_declarations(statements)) {
			if (!this.declaration_matches(declaration, requested_owner)) {
				continue;
			}
			return resolve_declaration({
				declaration,
				owner: requested_owner,
				use_site: object_site,
				known_aliases,
				visitor: object_visitor,
			});
		}
		return false;
	}

	/** Responsibilities: _named declaration matching_. **/
	private declaration_matches(declaration: ts.VariableDeclaration, name: string): boolean {
		return this._typescript.syntax.identifier(declaration.name).visit(
			(identifier) => identifier.text === name,
			() => false,
		);
	}

	/** Responsibilities: _statement callback lookup_. **/
	private statement_callback(statement: ts.Statement): TestCallbackResolution {
		return this._typescript.callable_declaration.function_declaration(statement).visit(
			(function_declaration) => this.function_callback(function_declaration),
			() =>
				this._typescript.member_declaration.variable_statement(statement).visit(
					(variable_statement) => this.variable_callback(variable_statement),
					() => TEST_CALLBACK_MISSING,
				),
		);
	}

	/** Responsibilities: _named function callback lookup_. **/
	private function_callback(declaration: ts.FunctionDeclaration): TestCallbackResolution {
		const request = this.current_request();
		if (declaration.name === undefined || declaration.name.text !== request.name) {
			return TEST_CALLBACK_MISSING;
		}
		return request.resolve(declaration);
	}

	/** Responsibilities: _variable callback lookup_. **/
	private variable_callback(statement: ts.VariableStatement): TestCallbackResolution {
		const request = this.current_request();
		const declarations = statement.declarationList.declarations;
		for (let index = declarations.length - 1; index >= 0; index -= 1) {
			const declaration = declarations[index];
			if (declaration === undefined || !this.declaration_matches(declaration, request.name)) {
				continue;
			}
			return request.resolve(declaration);
		}
		return TEST_CALLBACK_MISSING;
	}

	/** Responsibilities: _scope callback lookup_. **/
	private scope_callback(request: CallbackScopeRequest): TestCallbackResolution {
		const statements = this.scope_statements({ node: request.node });
		for (let index = statements.length - 1; index >= 0; index -= 1) {
			const statement = statements[index];
			if (statement === undefined) {
				continue;
			}
			const result = this.statement_callback(statement);
			if (result !== TEST_CALLBACK_MISSING) {
				return result;
			}
		}
		return TEST_CALLBACK_MISSING;
	}

	/** Responsibilities: _outer scope traversal_. **/
	private outer_scope(lexical_site: ts.Node, visit_scope: CallableTestCallbackScopeVisitor): boolean {
		let lexical_scope: ts.Node | undefined = lexical_site.parent;
		while (lexical_scope !== undefined) {
			if (visit_scope(lexical_scope)) {
				return true;
			}
			if (lexical_scope === this._source_file) {
				break;
			}
			lexical_scope = lexical_scope.parent;
		}
		return false;
	}

	/** Responsibilities: _current callback lookup request_. **/
	private current_request(): CallbackNameLookupRequest {
		const request = this._requests.at(-1);
		if (request === undefined) {
			throw new Error("Callback scope lookup request stack is empty");
		}
		return request;
	}

	/** Responsibilities: _scope initialization_. **/
	public constructor(source_file: ts.SourceFile, typescript: TypeScriptModuleAdapterDependencies) {
		this._source_file = source_file;
		this._requests = [];
		this._typescript = typescript;
	}

	/** Responsibilities: _callback lexical binding lookup_. **/
	public callback_binding(
		name: string,
		binding_site: ts.Node,
		resolve: CallableTestCallbackDeclarationResolver,
	): TestCallbackResolution {
		this._requests.push({ name, resolve });
		try {
			let result: TestCallbackResolution = TEST_CALLBACK_MISSING;
			this.outer_scope(binding_site, (scope) => {
				result = this.scope_callback({ node: scope });
				return result !== TEST_CALLBACK_MISSING;
			});
			return result;
		} finally {
			this._requests.pop();
		}
	}

	/** Responsibilities: _callback object lookup_. **/
	public callback_object(
		requested_owner: string,
		object_site: ts.Node,
		known_aliases: ReadonlySet<string>,
		object_visitor: CallableTestCallbackObjectVisitor,
		resolve_declaration: CallableTestCallbackObjectDeclarationResolver,
	): boolean {
		if (known_aliases.has(requested_owner)) {
			return false;
		}
		return this.outer_scope(object_site, (scope) =>
			this.scope_object({
				node: scope,
				object_site,
				requested_owner,
				known_aliases,
				object_visitor,
				resolve_declaration,
			}),
		);
	}
}
