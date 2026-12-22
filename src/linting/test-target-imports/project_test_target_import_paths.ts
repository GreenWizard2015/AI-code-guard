import { TEST_PATH_SUFFIXES } from "src/constants";
import { ProjectSourceContextImports } from "src/core/project-source/project_source_context_imports";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import { FileSystemTestPathChecker } from "src/linting/orchestration/runtime/test-targets/file_system_test_path_checker";
import { TestFileOrganization } from "src/linting/orchestration/runtime/test-targets/test_file_organization";
import { TestTargetImportExtractor } from "src/linting/test-target-imports/test_target_import_extractor";
import { TestTargetImportUsageIndex } from "src/linting/test-target-imports/test_target_import_usage_index";
import { TestTargetSource } from "src/linting/test_target_source";
import type { LintProjectContextContract, TestPathSyntaxContract } from "src/shared_services_protocols";
import type { ProjectSourceContextImportsContract } from "src/source_protocols";
import type { TestTargetLink } from "src/task_types";
import { TestPathSyntax } from "src/test_path_syntax";
import type {
	TestFileOrganizationContract,
	TestTargetImportResolverContract,
} from "src/testing_protocols";
import type { TestTargetImport } from "src/types";
import type { NormalizedAstSource } from "src/types";
import type {
	ProjectTestTargetImportPathsOptions,
	TestTargetOrganizationContext,
} from "src/linting/test-target-imports/types";
import { TestPathKind } from "src/types";

/** Responsibilities: _test import path resolution_, _declaration target lookup_. **/
export class ProjectTestTargetImportPaths implements TestTargetImportResolverContract {
	private readonly _root: string;
	private readonly _context: LintProjectContextContract;
	private readonly _imports: ProjectSourceContextImportsContract;
	private readonly _path_adapter: NodePathAdapterProtocol;
	private readonly _import_extractor: TestTargetImportExtractor;

	/** Responsibilities: _Python imported declaration path_. **/
	private python_declaration_path(importer: string, specifier: string, name: string): string {
		const candidate = this._imports.resolve(importer, specifier).path();
		if (candidate.length === 0) {
			return "";
		}
		const declarations = this._context.source_record(candidate).normalized_ast.source;
		if (this.python_declaration_match(declarations, name)) {
			return candidate;
		}
		return "";
	}

	/** Responsibilities: _Python declaration matching_. **/
	private python_declaration_match(declarations: NormalizedAstSource, imported_name: string): boolean {
		if (declarations.classes.some((item) => item.identity.name === imported_name)) {
			return true;
		}
		for (const item of declarations.functions) {
			if (item.identity.name !== imported_name) {
				continue;
			}
			if (item.identity.owner.length > 0) {
				continue;
			}
			if (item.identity.nested !== true) {
				return true;
			}
		}
		return false;
	}

	/** Responsibilities: _language-specific test imports_. **/
	private production_imports(source_path: string): TestTargetImport[] {
		const absolute_path = this._path_adapter.resolve(this._root, source_path);
		const source = this._context.source_record(absolute_path);
		if (source.language === "python") {
			return this._import_extractor.production_python(source.normalized_ast.source.python_imports, source.text);
		}
		return this._import_extractor.production_typescript(source.typescript_ast.source_file_node());
	}

	/** Responsibilities: _resolver-confirmed target links_. **/
	private append_target_link(
		source_path: string,
		context: TestTargetOrganizationContext,
		links: TestTargetLink[],
	): void {
		const absolute_path = this._path_adapter.resolve(this._root, source_path);
		const source = this._context.source_record(absolute_path);
		const imports = this.production_imports(source_path);
		if (imports.length === 0) {
			return;
		}
		const target_source = new TestTargetSource({
			file: source.relative_path,
			imports,
			python: source.language === "python",
			project_root: this._root,
			test_file_organization: context.organization,
			path_adapter: this._path_adapter,
		});
		const production_files = target_source.matching_target_paths(this);
		production_files.sort();
		if (production_files.length > 0) {
			links.push({ test_file: source.relative_path, production_files });
		}
	}

	/** Responsibilities: _test source organization_. **/
	private test_file_organization(source_paths: readonly string[]): TestFileOrganizationContract {
		return new TestFileOrganization(
			this._root,
			new FileSystemTestPathChecker(this._root, this._path_adapter, source_paths),
			this._path_adapter,
		);
	}

	/** Responsibilities: _project test target collection_. **/
	private collect_links(
		source_paths: readonly string[],
		organization_context: TestTargetOrganizationContext,
		path_syntax: TestPathSyntaxContract,
	): TestTargetLink[] {
		const links: TestTargetLink[] = [];
		for (const source_path of source_paths) {
			if (!path_syntax.classify(source_path).has(TestPathKind.TestFile)) {
				continue;
			}
			this.append_target_link(source_path, organization_context, links);
		}
		return links.sort((left, right) => left.test_file.localeCompare(right.test_file));
	}

	/** Responsibilities: _project import resolution initialization_. **/
	public constructor(options: ProjectTestTargetImportPathsOptions) {
		this._root = options.root;
		this._context = options.context;
		this._path_adapter = options.path_adapter;
		const import_adapters = {
			declarations: options.ast_adapters.declarations,
			expressions: options.ast_adapters.expressions,
			module_bindings: options.ast_adapters.module_analysis.module_bindings,
			traversal: options.ast_adapters.compiler.traversal,
		};
		this._import_extractor = new TestTargetImportExtractor(
			import_adapters,
			new TestTargetImportUsageIndex(import_adapters),
		);
		this._imports = new ProjectSourceContextImports({
			root: options.root,
			context: options.context,
			source_io: options.context.source_io(),
			map_cache: options.map_cache,
			import_index: options.import_index,
			path_adapter: options.path_adapter,
			ast_adapters: options.ast_adapters,
		});
	}

	/** Responsibilities: _top-level imported declaration paths_. **/
	public declaration_paths(file: string, imports: readonly TestTargetImport[], python: boolean): string[] {
		const importer = this._path_adapter.resolve(this._root, file);
		const paths: string[] = [];
		for (const item of imports) {
			for (const name of item.names) {
				let candidate = "";
				if (python) {
					candidate = this.python_declaration_path(importer, item.specifier, name);
				} else {
					candidate = this._imports.resolve(importer, item.specifier).declaration_path(name);
				}
				if (candidate.length > 0) {
					paths.push(this._path_adapter.relative(this._root, candidate).replaceAll("\\", "/"));
				}
			}
		}
		return paths;
	}

	/** Responsibilities: _source-relative import resolution_. **/
	public path(file: string, specifier: string): string {
		const importer = this._path_adapter.resolve(this._root, file);
		const candidate = this._imports.resolve(importer, specifier).path();
		if (candidate.length === 0) {
			return "";
		}
		return this._path_adapter.relative(this._root, candidate).replaceAll("\\", "/");
	}

	/** Responsibilities: _resolver-confirmed test target links_. **/
	public test_target_links(): TestTargetLink[] {
		const source_paths = this._context.files().map((source) => source.relative_path);
		const organization = this.test_file_organization(source_paths);
		const organization_context = { organization };
		const path_syntax = new TestPathSyntax(TEST_PATH_SUFFIXES);
		return this.collect_links(source_paths, organization_context, path_syntax);
	}
}
