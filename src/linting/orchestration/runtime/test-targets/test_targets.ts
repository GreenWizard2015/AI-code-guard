import { TYPESCRIPT_CACHE_OWNER } from "src/constants";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { TestTargetImport } from "src/types";
import { TestTargetImportExtractor } from "src/linting/test-target-imports/test_target_import_extractor";
import { TestTargetImportUsageIndex } from "src/linting/test-target-imports/test_target_import_usage_index";
import { TestTargetSource } from "src/linting/test_target_source";
import type { AstPythonImport } from "src/types";
import type { LintSourceRecordData } from "src/source_types";
import type { TestTargetsAstAdapters } from "src/linting/test-support/types";
import type {
	TestFileOrganizationContract,
	TestTargetImportResolverContract,
	TestTargetsContract,
} from "src/testing_protocols";
import type ts from "typescript";

/** Responsibilities: _test import matching_, _test target validation_. **/
export class TestTargets implements TestTargetsContract {
	private readonly _project_root: string;
	private readonly _test_file_organization: TestFileOrganizationContract;
	private readonly _import_resolver: TestTargetImportResolverContract;
	private readonly _ast_adapters: TestTargetsAstAdapters;
	private readonly _path_adapter: NodePathAdapterProtocol;
	private readonly _import_extractor: TestTargetImportExtractor;

	/** Responsibilities: _production import collection_. **/
	private imports(text: string, python: boolean, python_imports: readonly AstPythonImport[]): TestTargetImport[] {
		const parser = this._import_extractor;
		if (python) {
			return parser.production_python(python_imports, text).sort((left, right) => right.usage_count - left.usage_count);
		}
		const source = this._ast_adapters.source_files.source_file(
			TYPESCRIPT_CACHE_OWNER,
			text,
			true,
			TYPESCRIPT_CACHE_OWNER,
		);
		return parser.production_typescript(source).sort((left, right) => right.usage_count - left.usage_count);
	}

	/** Responsibilities: _production declaration matching_. **/
	/** Responsibilities: _initialization test target roots_. **/
	public constructor(
		project_root: string,
		test_file_organization: TestFileOrganizationContract,
		import_resolver: TestTargetImportResolverContract,
		ast_adapters: TestTargetsAstAdapters,
		path_adapter: NodePathAdapterProtocol,
	) {
		this._project_root = project_root;
		this._test_file_organization = test_file_organization;
		this._import_resolver = import_resolver;
		this._ast_adapters = ast_adapters;
		this._path_adapter = path_adapter;
		this._import_extractor = new TestTargetImportExtractor(
			ast_adapters,
			new TestTargetImportUsageIndex(ast_adapters),
		);
	}

	/** Responsibilities: _import target root validation_. **/
	public valid(file: string, text: string, python = false, python_imports: readonly AstPythonImport[] = []): boolean {
		const imports = this.imports(text, python, python_imports);
		if (imports.length === 0) {
			return false;
		}
		const test_source = new TestTargetSource(
			{
				file,
				imports,
				python,
				project_root: this._project_root,
				test_file_organization: this._test_file_organization,
				path_adapter: this._path_adapter,
			},
		);
		return test_source.matches_target(this._import_resolver);
	}

	/** Responsibilities: _TypeScript target validation_. **/
	public valid_typescript(file: string, source_file: ts.SourceFile): boolean {
		const import_parser = this._import_extractor;
		const production_imports = import_parser
			.production_typescript(source_file)
			.sort((left, right) => right.usage_count - left.usage_count);
		if (production_imports.length === 0) {
			return false;
		}
		const test_source = new TestTargetSource(
			{
				file,
				imports: production_imports,
				python: false,
				project_root: this._project_root,
				test_file_organization: this._test_file_organization,
				path_adapter: this._path_adapter,
			},
		);
		return test_source.matches_target(this._import_resolver);
	}

	/** Responsibilities: _source-record target validation_. **/
	public valid_source(source: LintSourceRecordData): boolean {
		if (source.language === "python") {
			const imports = source.normalized_ast.source.python_imports;
			return this.valid(source.relative_path, source.text, true, imports);
		}
		return this.valid_typescript(source.relative_path, source.typescript_ast.source_file_node());
	}
}
