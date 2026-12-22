import { JEST_GLOBALS_MODULE } from "src/constants";
import type {
	JestImportedAliasRegistration,
	JestLocalOperationAliasAstAdapters,
	JestLocalOperationAliasIndexOptions,
} from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/types";
import type { TypeScriptAstExpressionLiteralAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _Jest import alias indexing_, _framework namespace tracking_. **/
export class JestLocalOperationImportAliases {
	private readonly _source_file: ts.SourceFile;
	private readonly _operation_names: Set<string>;
	private readonly _aliases: Set<string>;
	private readonly _namespaces: Set<string>;
	private readonly _test_names: Set<string>;
	private readonly _suite_names: Set<string>;
	private readonly _framework_modules: ReadonlySet<string>;
	private readonly _adapters: JestLocalOperationAliasAstAdapters;
	private readonly _string_literals: TypeScriptAstExpressionLiteralAdapterProtocol;

	/** Responsibilities: _imported API alias registration_. **/
	private register_import_alias(registration: JestImportedAliasRegistration): void {
		if (this._operation_names.has(registration.imported_name)) {
			this._aliases.add(registration.local_name);
		}
		if (this._test_names.has(registration.imported_name)) {
			this._test_names.add(registration.local_name);
		}
		if (this._suite_names.has(registration.imported_name)) {
			this._suite_names.add(registration.local_name);
		}
		const is_jest_namespace = registration.imported_name === "jest";
		const is_vi_namespace = registration.imported_name === "vi";
		const is_framework_namespace = is_jest_namespace || is_vi_namespace;
		if (registration.namespace_import && is_framework_namespace) {
			this._namespaces.add(registration.local_name);
		}
	}

	/** Responsibilities: _named import alias collection_. **/
	private collect_named_imports(bindings: ts.NamedImports): void {
		for (const element of bindings.elements) {
			let imported_name = element.name.text;
			const property_name = element.propertyName;
			if (property_name !== undefined) {
				imported_name = property_name.getText(this._source_file);
			}
			this.register_import_alias({
				imported_name,
				local_name: element.name.text,
				namespace_import: true,
			});
		}
	}

	/** Responsibilities: _import clause alias collection_. **/
	private register_import_clause(import_clause: ts.ImportClause): void {
		const bindings = import_clause.namedBindings;
		if (bindings === undefined) {
			return;
		}
		if (this._adapters.module_bindings.is_namespace_import(bindings)) {
			this._namespaces.add(bindings.name.text);
			return;
		}
		if (this._adapters.module_bindings.is_named_imports(bindings)) {
			this.collect_named_imports(bindings);
		}
	}

	/** Responsibilities: _framework import alias initialization_. **/
	public constructor(options: JestLocalOperationAliasIndexOptions, adapters: JestLocalOperationAliasAstAdapters) {
		this._source_file = options.source_file;
		this._operation_names = options.operation_names;
		this._aliases = options.aliases;
		this._namespaces = options.namespaces;
		this._test_names = options.test_names;
		this._suite_names = options.suite_names;
		this._framework_modules = new Set([JEST_GLOBALS_MODULE, "vitest", "mocha"]);
		this._adapters = adapters;
		this._string_literals = adapters.expressions.literals;
	}

	/** Responsibilities: _framework import statement registration_. **/
	public register_import_statement(statement: ts.Statement): void {
		if (!this._adapters.module_bindings.is_import_declaration(statement)) {
			return;
		}
		if (!this._string_literals.is_string_literal(statement.moduleSpecifier)) {
			return;
		}
		if (!this._framework_modules.has(statement.moduleSpecifier.text)) {
			return;
		}
		const import_clause = statement.importClause;
		if (import_clause !== undefined) {
			this.register_import_clause(import_clause);
		}
	}

	/** Responsibilities: _framework import alias indexing_. **/
	public collect(source_file: ts.SourceFile): void {
		for (const statement of source_file.statements) {
			this.register_import_statement(statement);
		}
	}
}
