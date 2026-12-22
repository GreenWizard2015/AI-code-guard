import type { CompositionModelContract } from "src/contracts/protocols/composition_protocols";
import type { PythonCompositionImportsContract } from "src/contracts/protocols/lint_runtime_protocols";
import { TypeScriptModuleExportsContext } from "src/focused/module-resolution/exports/type_script_module_exports_context";
import { TypeScriptCompositionModel } from "src/linting/composition/type_script_composition_model";
import type { CompositionModelOptions } from "src/linting/composition/types";
import { ClassDependencyMap } from "src/linting/composition_analysis/class_dependency_map";
import { PythonCompositionImports } from "src/linting/composition_analysis/python_composition_imports";
import type { ClassGraph, CodeClass, CompositionResult } from "src/model_types";
import type { LintSourceRecordData, PythonProjectImportContext } from "src/source_types";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptModuleExportsContract } from "src/type_script_module_protocols";
import type { NormalizedAstFile } from "src/types";
import type { NormalizedAstSource } from "src/types";

/** Responsibilities: _TypeScript composition parsing_, _Python composition parsing_. **/
export class CompositionModel implements CompositionModelContract {
	private readonly _python_language: "python";
	private readonly _project_root: string;
	private readonly _import_context: PythonProjectImportContext;
	private readonly _export_resolver: TypeScriptModuleExportsContract;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;

	/** Responsibilities: _TypeScript composition parsing_. **/
	private typescript_composition(source: LintSourceRecordData): CompositionResult {
		const builder = new TypeScriptCompositionModel({
			file: source.absolute_path,
			source_file: source.typescript_ast.source_file_node(),
			export_resolver: this._export_resolver,
			ast_adapters: this._ast_adapters,
		});
		return { classes: builder.classes(), imports: builder.imports() };
	}

	/** Responsibilities: _Python composition parsing_. **/
	private python_composition(
		source: LintSourceRecordData,
		python_composition_imports: PythonCompositionImportsContract,
	): CompositionResult {
		const classes = this.python_class_compositions(source.absolute_path, source.normalized_ast.source);
		return {
			classes,
			imports: python_composition_imports.python_imports(
				source.absolute_path,
				source.normalized_ast.source.python_imports,
			),
		};
	}

	/** Responsibilities: _Python class composition records_. **/
	private python_class_compositions(absolute_path: string, source: NormalizedAstSource): CodeClass[] {
		return source.classes.map((node) => {
			let dependencies: string[] = [];
			if (node.structure.dependencies !== undefined) {
				dependencies = node.structure.dependencies;
			}
			return {
				key: `${absolute_path}:${node.identity.name}`,
				file: absolute_path,
				line: node.identity.start,
				name: node.identity.name,
				dependencies,
				language: "python",
			};
		});
	}

	/** Responsibilities: _composition graph registration_. **/
	private append_composition(graph: ClassGraph, file: string, composition: CompositionResult): void {
		graph.imports_by_file.set(file, composition.imports);
		graph.classes_by_file.set(file, new Map(composition.classes.map((item) => [item.name, item])));
		for (const item of composition.classes) {
			graph.classes.set(item.key, item);
		}
	}

	/** Responsibilities: _initialization project module resolver_. **/
	public constructor(options: CompositionModelOptions) {
		this._python_language = "python";
		this._ast_adapters = options.ast_adapters;
		this._project_root = options.path_adapter.resolve(options.project_root);
		this._import_context = options.import_context;
		const export_context = new TypeScriptModuleExportsContext({
			project_root: this._project_root,
			source_files: options.source_resolver,
			filesystem_fallback: options.filesystem_fallback,
			source_io: options.source_io,
			path_adapter: options.path_adapter,
			typescript: options.ast_adapters.typescript,
		});
		this._export_resolver = export_context.module_exports();
	}

	/** Responsibilities: _composition graph source addition_. **/
	public add_files(graph: ClassGraph, sources: readonly LintSourceRecordData[]): void {
		const source_asts = new Map<string, NormalizedAstFile>();
		for (const source of sources) {
			if (source.language === this._python_language) {
				source_asts.set(source.absolute_path, source.normalized_ast);
			}
		}
		const python_composition_imports = new PythonCompositionImports(this._import_context, source_asts);
		for (const source of sources) {
			let composition: CompositionResult;
			if (source.language === this._python_language) {
				composition = this.python_composition(source, python_composition_imports);
			} else {
				composition = this.typescript_composition(source);
			}
			this.append_composition(graph, source.absolute_path, composition);
		}
	}

	/** Responsibilities: _composition graph_. **/
	public class_graph(sources: readonly LintSourceRecordData[]): ClassGraph {
		const graph: ClassGraph = {
			classes: new Map(),
			classes_by_file: new Map(),
			imports_by_file: new Map(),
		};
		this.add_files(graph, sources);
		const resolver = new ClassDependencyMap(
			graph.classes,
			graph.classes_by_file,
			graph.imports_by_file,
			this._export_resolver,
		);
		resolver.all_items(graph.classes.values());
		return graph;
	}
}
