import type { GlobalProcessShadowLookup } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/imported-helpers/process-analysis/type_script_global_process_argument_analysis_types";
import { TypeScriptImportedHelperBindingPathLookup } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/imported-helpers/process-analysis/type_script_imported_helper_binding_path_lookup";
import type {
	ProcessGlobalShadowNameQuery,
	ProcessGlobalShadowRequest,
} from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/imported-helpers/type_script_imported_helper_process_value_types";
import type { ProcessValueAnalysisHostContract } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/types";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _process global binding analysis_, _lexical shadow lookup_. **/
export class TypeScriptProcessGlobalBindingAnalysis implements GlobalProcessShadowLookup {
	private readonly _host: ProcessValueAnalysisHostContract;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _function parameter shadowing_. **/
	private function_parameter_shadows(parameter_query: ProcessGlobalShadowNameQuery): boolean {
		return this._typescript.callable_declaration.function_like(parameter_query.scope).visit(
			(scope) => {
				const binding_paths = new TypeScriptImportedHelperBindingPathLookup(parameter_query.name, this._typescript);
				return scope.parameters.some((parameter) => {
					return binding_paths.contains_binding(parameter.name);
				});
			},
			() => false,
		);
	}

	/** Responsibilities: _block declaration shadowing_. **/
	private scope_statement_shadows(scope_query: ProcessGlobalShadowNameQuery): boolean {
		const block_result = this._typescript.statement.block(scope_query.scope).visit(
			(block) => block.statements.some((statement) => this.statement_shadows(statement, scope_query.name)),
			() => undefined,
		);
		if (block_result !== undefined) {
			return block_result;
		}
		return this._typescript.syntax.source_file(scope_query.scope).visit(
			(source_file) => source_file.statements.some((statement) => this.statement_shadows(statement, scope_query.name)),
			() => false,
		);
	}

	/** Responsibilities: _single statement shadow lookup_. **/
	private statement_shadows(statement: ts.Statement, shadow_name: string): boolean {
		return this._typescript.member_declaration.variable_statement(statement).visit(
			(variable_statement) => this.variable_statement_shadows(variable_statement, shadow_name),
			() =>
				this._typescript.callable_declaration.function_declaration(statement).visit(
					(declaration) => this.named_declaration_shadows(declaration, shadow_name),
					() =>
						this._typescript.declaration_structure.class_declaration(statement).visit(
							(declaration) => this.named_declaration_shadows(declaration, shadow_name),
							() => this.import_statement_shadows(statement, shadow_name),
						),
				),
		);
	}

	/** Responsibilities: _variable statement shadowing_. **/
	private variable_statement_shadows(variable_statement: ts.VariableStatement, variable_name: string): boolean {
		const binding_paths = new TypeScriptImportedHelperBindingPathLookup(variable_name, this._typescript);
		return variable_statement.declarationList.declarations.some((declaration) => {
			return binding_paths.contains_binding(declaration.name);
		});
	}

	/** Responsibilities: _import statement shadowing_. **/
	private import_statement_shadows(import_statement: ts.Statement, imported_name: string): boolean {
		return this._typescript.module_import.import_declaration(import_statement).visit(
			(declaration) => {
				if (declaration.importClause === undefined) {
					return false;
				}
				return this._host.import_binding_names(declaration.importClause).has(imported_name);
			},
			() => false,
		);
	}

	/** Responsibilities: _named declaration shadowing_. **/
	private named_declaration_shadows(declaration: ts.NamedDeclaration, requested_name: string): boolean {
		if (declaration.name === undefined) {
			return false;
		}
		return this._typescript.syntax.identifier(declaration.name).visit(
			(name) => name.text === requested_name,
			() => false,
		);
	}

	/** Responsibilities: _global binding analysis setup_. **/
	public constructor(host: ProcessValueAnalysisHostContract, typescript: TypeScriptModuleAdapterDependencies) {
		this._host = host;
		this._typescript = typescript;
	}

	/** Responsibilities: _identifier shadow lookup_. **/
	public scope_shadows(scope: ts.Node, name: string): boolean {
		const query = { scope, name };
		return this.function_parameter_shadows(query) || this.scope_statement_shadows(query);
	}

	/** Responsibilities: _identifier shadow lookup_. **/
	public identifier_shadowed(identifier: ts.Identifier, location: ts.Node): boolean {
		const request: ProcessGlobalShadowRequest = { identifier, location };
		let scope: ts.Node | undefined = request.location.parent;
		while (scope !== undefined) {
			if (this.scope_shadows(scope, request.identifier.text)) {
				return true;
			}
			scope = scope.parent;
		}
		return false;
	}
}
