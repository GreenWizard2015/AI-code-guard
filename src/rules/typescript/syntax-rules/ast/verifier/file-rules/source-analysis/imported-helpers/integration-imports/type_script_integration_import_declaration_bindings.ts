import type { TypeScriptModuleSpecifierCollectorContract } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/imported-helpers/protocols";
import type {
	IntegrationImportClauseRequest,
	IntegrationNamedBindingsRequest,
} from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/types";
import type { TestIntegrationPathSyntaxContract } from "src/shared_services_protocols";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _ES import bindings_, _import-equals bindings_, _side-effect imports_. **/
export class TypeScriptIntegrationImportDeclarationBindings {
	private readonly _path_syntax: TestIntegrationPathSyntaxContract;
	private readonly _specifier_collector: TypeScriptModuleSpecifierCollectorContract;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;
	private readonly _names: Map<string, string>;
	private readonly _side_effects: string[];

	/** Responsibilities: _ES import clause bindings_. **/
	private append_import_clause(request: IntegrationImportClauseRequest): void {
		const { clause, specifier } = request;
		if (clause.isTypeOnly) {
			return;
		}
		if (clause.name !== undefined) {
			this._names.set(clause.name.text, specifier);
		}
		const named_bindings = clause.namedBindings;
		if (named_bindings !== undefined) {
			this.append_named_bindings({ bindings: named_bindings, specifier });
		}
	}

	/** Responsibilities: _named import bindings_. **/
	private append_named_bindings(request: IntegrationNamedBindingsRequest): void {
		const { bindings, specifier } = request;
		this._typescript.module_import.namespace_import(bindings).visit(
			(namespace_import) => {
				this._names.set(namespace_import.name.text, specifier);
			},
			() =>
				this._typescript.module_import.named_imports(bindings).visit(
					(named_imports) => {
						for (const element of named_imports.elements) {
							if (!element.isTypeOnly) {
								this._names.set(element.name.text, specifier);
							}
						}
					},
					() => undefined,
				),
		);
	}

	/** Responsibilities: _import declaration binding setup_. **/
	public constructor(
		path_syntax: TestIntegrationPathSyntaxContract,
		specifier_collector: TypeScriptModuleSpecifierCollectorContract,
		typescript: TypeScriptModuleAdapterDependencies,
		names: Map<string, string>,
		side_effects: string[],
	) {
		this._path_syntax = path_syntax;
		this._specifier_collector = specifier_collector;
		this._typescript = typescript;
		this._names = names;
		this._side_effects = side_effects;
	}

	/** Responsibilities: _import-equals bindings_. **/
	public append_import_equals(import_equals: ts.ImportEqualsDeclaration): void {
		if (import_equals.isTypeOnly) {
			return;
		}
		const specifier = this._specifier_collector.specifier(import_equals);
		if (this._path_syntax.integration_import_present([specifier])) {
			this._names.set(import_equals.name.text, specifier);
		}
	}

	/** Responsibilities: _ES import bindings_. **/
	public append_es_import(import_declaration: ts.ImportDeclaration): void {
		this._typescript.syntax.string_literal(import_declaration.moduleSpecifier).visit(
			(module_specifier) => {
				const specifier = module_specifier.text;
				if (!this._path_syntax.integration_import_present([specifier])) {
					return;
				}
				const clause = import_declaration.importClause;
				if (clause === undefined) {
					this._side_effects.push(specifier);
					return;
				}
				this.append_import_clause({ clause, specifier });
			},
			() => undefined,
		);
	}
}
