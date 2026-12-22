import type { StringSetMap } from "src/analysis_types";
import type { PythonImportResolutionContract } from "src/python_protocols";
import type { ImportedFunction, NormalizedAstFile } from "src/types";

/** Responsibilities: _Python field collection inputs_. **/
export type PythonClassFieldCollectionOptions = {
	file: string;
	ast: NormalizedAstFile;
	repo_root: string;
	function_by_file: StringSetMap;
	files: ReadonlySet<string>;
	python_import_resolution: PythonImportResolutionContract;
};

/** Responsibilities: _Python field project context_. **/
export type PythonProjectFieldContext = {
	readonly repo_root: string;
	readonly function_by_file: StringSetMap;
	readonly files: ReadonlySet<string>;
	readonly python_import_resolution: PythonImportResolutionContract;
};

/** Responsibilities: _Python class field source_. **/
export type PythonProjectFieldSource = {
	readonly file: string;
	readonly ast: NormalizedAstFile;
	readonly project: PythonProjectFieldContext;
};

/** Responsibilities: _Python field analysis context_. **/
export type FieldContext = {
	repo_root: string;
	imports: Map<string, ImportedFunction>;
	function_by_file: StringSetMap;
};
