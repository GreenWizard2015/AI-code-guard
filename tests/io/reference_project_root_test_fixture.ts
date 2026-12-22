import ts from "typescript";
import { InMemoryProjectSourceIO } from "src/io/in_memory_project_source_io";
import { TypeScriptModuleExports } from "src/parser/analysis/module-resolution/type_script_module_exports";
import type {
	ReferenceProjectRootTestDependencies,
	ReferenceProjectRootTestRequest,
} from "tests/io/types";

/** Responsibilities: _source file mapping_, _module import resolution_. **/
export class ReferenceProjectRootTestFixture {
	private readonly _dependencies: ReferenceProjectRootTestDependencies;

	/** Responsibilities: _reference project fixture dependencies_. **/
	public constructor(dependencies: ReferenceProjectRootTestDependencies) {
		this._dependencies = dependencies;
	}

	/** Responsibilities: _project source file mapping_. **/
	public source_files(files: ReadonlyMap<string, string>): Map<string, ts.SourceFile> {
		const source_files = new Map<string, ts.SourceFile>();
		for (const [file, text] of files) {
			source_files.set(file, ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true));
		}
		return source_files;
	}

	/** Responsibilities: _reference project import resolution_. **/
	public imported_file_for(request: ReferenceProjectRootTestRequest): string {
		const source_files = this.source_files(request.source_files);
		const resolver = new TypeScriptModuleExports({
			project_root: request.project_root,
			source_files: this._dependencies.source_file_map_cache.for_map(source_files),
			filesystem_fallback: false,
			source_io: new InMemoryProjectSourceIO(request.source_texts, this._dependencies.path_adapter),
			path_adapter: this._dependencies.path_adapter,
			ast_adapters: this._dependencies.ast_adapters,
		});
		const source = ts.createSourceFile(request.entry_file, request.entry_text, ts.ScriptTarget.Latest, true);
		const statement = source.statements.find(ts.isImportDeclaration);
		if (statement === undefined) {
			return "";
		}
		return resolver.imported_file(source, statement);
	}
}
