import type { ModuleBindingAdapterProtocol } from "src/project_protocols";
import { TypeScriptDefaultBoundaryAliases } from "src/rules/typescript/syntax-rules/ast/verifier/project-rules/boundary-aliases/type_script_default_boundary_aliases";
import { TypeScriptNamedBoundaryAliases } from "src/rules/typescript/syntax-rules/ast/verifier/project-rules/boundary-aliases/type_script_named_boundary_aliases";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstExpressionLiteralAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type { TypeScriptModuleResolverContract } from "src/type_script_module_protocols";
import type { AstReferenceAlias } from "src/types";
import type { TypeScriptBoundaryAliasesContract } from "src/typescript_runtime_protocols";
import type ts from "typescript";

/** Responsibilities: _import alias collection_, _module identity resolution_. **/
export class TypeScriptBoundaryAliases implements TypeScriptBoundaryAliasesContract {
	private readonly _resolver: TypeScriptModuleResolverContract;
	private readonly _module_bindings: ModuleBindingAdapterProtocol;
	private readonly _expression_literals: TypeScriptAstExpressionLiteralAdapterProtocol;
	private readonly _default_aliases: TypeScriptDefaultBoundaryAliases;
	private readonly _named_aliases: TypeScriptNamedBoundaryAliases;

	/** Responsibilities: _import boundary aliases_. **/
	private append_import_aliases(
		aliases: AstReferenceAlias[],
		source_file: ts.SourceFile,
		statement: ts.Statement,
	): void {
		if (!this._module_bindings.is_import_declaration(statement)) {
			return;
		}
		if (!this._expression_literals.is_string_literal(statement.moduleSpecifier)) {
			return;
		}
		const module_path = this._resolver.module_symbol(source_file.fileName, statement.moduleSpecifier.text);
		if (module_path.length === 0 || statement.importClause === undefined) {
			return;
		}
		this._default_aliases.append(aliases, statement.importClause, module_path);
		this._named_aliases.append(aliases, statement.importClause, module_path);
	}

	/** Responsibilities: _boundary alias resolver initialization_. **/
	public constructor(resolver: TypeScriptModuleResolverContract, ast_adapters: TypeScriptAstAdapterDependencies) {
		this._resolver = resolver;
		this._module_bindings = ast_adapters.module_analysis.module_bindings;
		this._expression_literals = ast_adapters.expressions.literals;
		this._default_aliases = new TypeScriptDefaultBoundaryAliases(resolver);
		this._named_aliases = new TypeScriptNamedBoundaryAliases(resolver, ast_adapters.module_analysis.module_bindings);
	}

	/** Responsibilities: _source boundary aliases_. **/
	public collect(source_file: ts.SourceFile, existing: readonly AstReferenceAlias[]): AstReferenceAlias[] {
		const aliases = [...existing];
		for (const statement of source_file.statements) {
			this.append_import_aliases(aliases, source_file, statement);
		}
		return aliases;
	}
}
