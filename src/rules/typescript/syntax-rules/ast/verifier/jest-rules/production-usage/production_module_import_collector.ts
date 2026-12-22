import type { ModuleBindingAdapterProtocol } from "src/project_protocols";
import type {
	JestProductionImportAstAdapters,
	ProductionImportIndexOptions,
	ResolvedModuleImport,
} from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/production-usage/types";
import type { TestPathSyntaxContract } from "src/shared_services_protocols";
import type { TypeScriptAstExpressionLiteralAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import {
	ResolvedTypeScriptDeclarationKind,
	type TypeScriptModuleResolverContract,
} from "src/type_script_module_protocols";
import { TestPathKind } from "src/types";
import type ts from "typescript";

/** Responsibilities: _production module binding collection_, _TestFixture import classification_. **/
export class ProductionModuleImportCollector {
	private readonly _test_path_syntax: TestPathSyntaxContract;
	private readonly _source_file: ts.SourceFile;
	private readonly _resolver: TypeScriptModuleResolverContract;
	private readonly _names: Set<string>;
	private readonly _namespaces: Map<string, string>;
	private readonly _test_fixture_names: Set<string>;
	private readonly _expression_literals: TypeScriptAstExpressionLiteralAdapterProtocol;
	private readonly _module_bindings: ModuleBindingAdapterProtocol;

	/** Responsibilities: _default production binding resolution_. **/
	private append_default_binding(default_clause: ts.ImportClause, default_source: string): void {
		const default_binding = default_clause.name;
		if (default_binding !== undefined) {
			const resolved = this._resolver.resolve({ file: default_source, name: "default" });
			const kind = this._resolver.symbol_kind(resolved);
			if (kind === ResolvedTypeScriptDeclarationKind.Class || kind === ResolvedTypeScriptDeclarationKind.Function) {
				this._names.add(default_binding.text);
			}
		}
	}

	/** Responsibilities: _named production binding resolution_. **/
	private append_named_bindings(named_bindings: ts.NamedImports, named_source: string): void {
		for (const element of named_bindings.elements) {
			if (element.isTypeOnly) {
				continue;
			}
			let imported_name = element.name.text;
			const exported_name = element.propertyName;
			if (exported_name !== undefined) {
				imported_name = exported_name.text;
			}
			const resolved = this._resolver.resolve({ file: named_source, name: imported_name });
			const kind = this._resolver.symbol_kind(resolved);
			if (kind === ResolvedTypeScriptDeclarationKind.Class || kind === ResolvedTypeScriptDeclarationKind.Function) {
				this._names.add(element.name.text);
			}
		}
	}

	/** Responsibilities: _TestFixture module classification_. **/
	private fixture_module(module_path: string): boolean {
		const normalized_path = module_path.replaceAll("\\", "/");
		if (normalized_path === "tests/core/test-fixture") {
			return true;
		}
		if (normalized_path.endsWith("/tests/core/test-fixture")) {
			return true;
		}
		return normalized_path.endsWith("/tests/core/test-fixture.ts");
	}

	/** Responsibilities: _TestFixture import collection_. **/
	private append_fixture_imports(fixture_import: ResolvedModuleImport): void {
		if (!this.fixture_module(fixture_import.module_path)) {
			return;
		}
		const bindings = fixture_import.clause.namedBindings;
		if (bindings === undefined || !this._module_bindings.is_named_imports(bindings)) {
			return;
		}
		for (const element of bindings.elements) {
			let imported_name = element.name.text;
			const exported_name = element.propertyName;
			if (exported_name !== undefined) {
				imported_name = exported_name.text;
			}
			if (imported_name === "TestFixture") {
				this._test_fixture_names.add(element.name.text);
			}
		}
	}

	/** Responsibilities: _production import binding initialization_. **/
	public constructor(
		options: ProductionImportIndexOptions,
		ast_adapters: JestProductionImportAstAdapters,
		names: Set<string>,
		namespaces: Map<string, string>,
		test_fixture_names: Set<string>,
	) {
		this._test_path_syntax = options.test_path_syntax;
		this._source_file = options.source_file;
		this._resolver = options.resolver;
		this._names = names;
		this._namespaces = namespaces;
		this._test_fixture_names = test_fixture_names;
		this._expression_literals = ast_adapters.expressions.literals;
		this._module_bindings = ast_adapters.module_bindings;
	}

	/** Responsibilities: _production import binding classification_. **/
	public append_module_bindings(module_import: ResolvedModuleImport): void {
		if (this._test_path_syntax.classify(module_import.module_path).has(TestPathKind.TestFile)) {
			this.append_fixture_imports(module_import);
			return;
		}
		const bindings = module_import.clause.namedBindings;
		if (bindings !== undefined && this._module_bindings.is_namespace_import(bindings)) {
			this._namespaces.set(bindings.name.text, module_import.module_path);
		}
		this.append_default_binding(module_import.clause, module_import.module_path);
		if (bindings !== undefined && this._module_bindings.is_named_imports(bindings)) {
			this.append_named_bindings(bindings, module_import.module_path);
		}
	}

	/** Responsibilities: _import declaration resolution_. **/
	public append_import(statement: ts.Statement): void {
		if (!this._module_bindings.is_import_declaration(statement)) {
			return;
		}
		const clause = statement.importClause;
		if (clause === undefined || clause.isTypeOnly) {
			return;
		}
		if (!this._expression_literals.is_string_literal(statement.moduleSpecifier)) {
			return;
		}
		const module_path = this._resolver.module_symbol(this._source_file.fileName, statement.moduleSpecifier.text);
		this.append_module_bindings({ module_path, clause });
	}
}
