import { PYTHON_LANGUAGE, TEST_PATH_SUFFIXES, TYPESCRIPT_LANGUAGE } from "src/constants";
import { TYPESCRIPT_INTEGRATION_IMPORT_ROOTS } from "src/linting/constants";
import type { TypeScriptRuleScopeContract } from "src/linting/types";
import type { CodeCategoryIndexContract } from "src/rules/support/protocols";
import type { TypeScriptIntegrationSourceIndex } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/types";
import type {
	TypeScriptFileTextScopeContract,
	TypeScriptIntegrationContext,
} from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/types";
import type { TestIntegrationPathSyntaxContract } from "src/shared_services_protocols";
import { TestPathSyntax } from "src/test_path_syntax";

/** Responsibilities: _source category indexing_, _integration source indexing_, _integration path policy_. **/
export class TypeScriptFileTextScope implements TypeScriptFileTextScopeContract {
	private readonly _category_index: CodeCategoryIndexContract;
	private readonly _integration_sources: TypeScriptIntegrationSourceIndex;
	private readonly _integration_scope: TestIntegrationPathSyntaxContract;

	/** Responsibilities: _project text scope initialization_. **/
	public constructor(scope: TypeScriptRuleScopeContract, category_index: CodeCategoryIndexContract) {
		const typescript_sources = scope.source_files(TYPESCRIPT_LANGUAGE);
		const python_sources = scope.source_files(PYTHON_LANGUAGE);
		const project_sources = [...typescript_sources, ...python_sources];
		category_index.index_sources(project_sources);
		this._category_index = category_index;
		this._integration_sources = new Map(
			typescript_sources.map((source) => [source.relative_path, source.typescript_ast.source_file_node()]),
		);
		this._integration_scope = new TestPathSyntax(
			TEST_PATH_SUFFIXES,
			TYPESCRIPT_INTEGRATION_IMPORT_ROOTS,
			project_sources.map((source) => source.relative_path),
		);
	}

	/** Responsibilities: _project category index_. **/
	public categories(): CodeCategoryIndexContract {
		return this._category_index;
	}

	/** Responsibilities: _integration source context_. **/
	public integration_context(): TypeScriptIntegrationContext {
		return {
			sources: this._integration_sources,
			path_syntax: this._integration_scope,
		};
	}
}
