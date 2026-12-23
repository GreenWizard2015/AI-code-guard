import {
	DUNDER_TESTS_DIRECTORY_FRAGMENT,
	DUNDER_TESTS_DIRECTORY_NAME,
	DUNDER_TESTS_DIRECTORY_PREFIX,
	TESTS_DIRECTORY_FRAGMENT,
	TESTS_DIRECTORY_PREFIX,
} from "src/constants";
import type { TestIntegrationPathSyntaxContract } from "src/shared_services_protocols";
import type { PythonImportSessionContract } from "src/source_protocols";
import type { NormalizedAstFile } from "src/types";
import type { AstPythonImport } from "src/types";

/** Responsibilities: _helper import classification_, _transitive marker lookup_. **/
export class PythonImportedHelperIntegrationScanner {
	private readonly _source_file: string;
	private readonly _imports: readonly AstPythonImport[];
	private readonly _project_sources: ReadonlyMap<string, NormalizedAstFile>;
	private readonly _import_session: PythonImportSessionContract;
	private readonly _path_syntax: TestIntegrationPathSyntaxContract;

	/** Responsibilities: _test helper path classification_. **/
	private test_helper_path(candidate_path: string): boolean {
		if (candidate_path.length === 0) {
			return false;
		}
		const normalized = candidate_path.replaceAll("\\", "/");
		const path_segments = normalized.split("/");
		const in_tests_tree =
			normalized.startsWith(TESTS_DIRECTORY_PREFIX) || normalized.includes(TESTS_DIRECTORY_FRAGMENT);
		const dunder_test_tree =
			normalized.startsWith(DUNDER_TESTS_DIRECTORY_PREFIX) ||
			normalized.includes(DUNDER_TESTS_DIRECTORY_FRAGMENT) ||
			path_segments.includes(DUNDER_TESTS_DIRECTORY_NAME);
		return in_tests_tree || dunder_test_tree;
	}

	/** Responsibilities: _recursive helper dependency detection_. **/
	private module_has_marker(module_path: string, visited: ReadonlySet<string>): boolean {
		if (visited.has(module_path)) {
			return false;
		}
		const source = this._project_sources.get(module_path);
		if (source === undefined) {
			return false;
		}
		const imports = source.source.python_imports ?? [];
		const direct_marker = this.imports_have_marker(imports);
		if (direct_marker) {
			return true;
		}
		const next_visited = new Set([...visited, module_path]);
		return this.imports_reach_marker(module_path, imports, next_visited);
	}

	/** Responsibilities: _direct integration marker detection_. **/
	private imports_have_marker(imports: readonly AstPythonImport[]): boolean {
		for (const imported of imports) {
			if (this._path_syntax.integration_import_present([imported.module])) {
				return true;
			}
		}
		return false;
	}

	/** Responsibilities: _transitive helper marker detection_. **/
	private imports_reach_marker(
		importer_path: string,
		imports: readonly AstPythonImport[],
		visited: ReadonlySet<string>,
	): boolean {
		for (const imported of imports) {
			const imported_file = this._import_session.resolve_import({
				importer: importer_path,
				specifier: imported.module,
			});
			if (this.test_helper_path(imported_file) && this.module_has_marker(imported_file, visited)) {
				return true;
			}
		}
		return false;
	}

	/** Responsibilities: _imported helper binding aliases_. **/
	private imported_bindings(import_record: AstPythonImport, imported: string): string[] {
		if (import_record.kind === "from") {
			const has_unaliased_wildcard = import_record.names.some((name) => name.name === "*" && name.alias.length === 0);
			if (has_unaliased_wildcard) {
				return this.wildcard_bindings(imported);
			}
		}
		return this.explicit_bindings(import_record);
	}

	/** Responsibilities: _wildcard import bindings_. **/
	private wildcard_bindings(imported: string): string[] {
		const source = this._project_sources.get(imported);
		if (source === undefined) {
			return [];
		}
		return source.module_declarations.python_exports;
	}

	/** Responsibilities: _explicit import bindings_. **/
	private explicit_bindings(item: AstPythonImport): string[] {
		const names: string[] = [];
		for (const name of item.names) {
			if (name.alias.length > 0) {
				names.push(name.alias);
			} else if (item.kind === "import") {
				const module_name_parts = item.module.split(".");
				const root_module_name = module_name_parts[0] ?? item.module;
				names.push(root_module_name);
			} else {
				names.push(name.name);
			}
		}
		return names;
	}

	/** Responsibilities: _eligible imported helper bindings_. **/
	private bindings_for_import(candidate_import: AstPythonImport): string[] {
		if (this._path_syntax.integration_import_present([candidate_import.module])) {
			return [];
		}
		const imported = this._import_session.resolve_import({
			importer: this._source_file,
			specifier: candidate_import.module,
		});
		if (imported.length === 0) {
			return [];
		}
		const integration_helper = this._path_syntax.inside_integration_tree(imported);
		const marked_helper = this.test_helper_path(imported) && this.module_has_marker(imported, new Set());
		if (!integration_helper && !marked_helper) {
			return [];
		}
		return this.imported_bindings(candidate_import, imported);
	}

	/** Responsibilities: _helper import source_, _project lookup services_. **/
	public constructor(
		source_file: string,
		imports: readonly AstPythonImport[],
		project_sources: ReadonlyMap<string, NormalizedAstFile>,
		import_session: PythonImportSessionContract,
		path_syntax: TestIntegrationPathSyntaxContract,
	) {
		this._source_file = source_file;
		this._imports = imports;
		this._project_sources = project_sources;
		this._import_session = import_session;
		this._path_syntax = path_syntax;
	}

	/** Responsibilities: _imported helper binding collection_. **/
	public binding_names(): string[] {
		const names: string[] = [];
		for (const item of this._imports) {
			names.push(...this.bindings_for_import(item));
		}
		return [...new Set(names)];
	}

	/** Responsibilities: _file helper dependency classification_. **/
	public marker_imported(): boolean {
		for (const item of this._imports) {
			if (this._path_syntax.integration_import_present([item.module])) {
				continue;
			}
			const imported = this._import_session.resolve_import({ importer: this._source_file, specifier: item.module });
			if (this.test_helper_path(imported) && this.module_has_marker(imported, new Set())) {
				return true;
			}
		}
		return false;
	}
}
