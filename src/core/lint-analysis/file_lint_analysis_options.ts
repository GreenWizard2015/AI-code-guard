import type {
	FileLintAnalysisOptionsContract,
	FileLintAnalysisOptionsData,
} from "src/core/lint-analysis/types";
import type { IOContract } from "src/io/protocols";
import type { TypeScriptAstNodeObserverRegistryConstructorContract } from "src/parser/analysis/protocols";
import type { LintRunState, ProjectNames } from "src/project_analysis_types";
import type { ProjectAnalysisIdentityContract } from "src/runtime_protocols";
import type { LintStageTimerContract } from "src/shared_services_protocols";
import type { ProjectSourceIOContract, PythonImportFileIndexContract } from "src/source_protocols";
import type { LintSourceRecordData } from "src/source_types";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";

/** Responsibilities: _FileLintAnalysisOptions data_, _LintRunState access_. **/
export class FileLintAnalysisOptions implements FileLintAnalysisOptionsContract {
	private readonly _data: FileLintAnalysisOptionsData;

	/** Responsibilities: _file lint analysis inputs_. **/
	public constructor(data: FileLintAnalysisOptionsData) {
		this._data = data;
	}

	/** Responsibilities: _LintRunState access_. **/
	public state(): LintRunState {
		return this._data.source.state;
	}

	/** Responsibilities: _source record access_. **/
	public source_records(): readonly LintSourceRecordData[] {
		return this._data.source.source_records;
	}

	/** Responsibilities: _source relative path access_. **/
	public source_relative_paths(): ReadonlyMap<string, string> {
		return this._data.source.source_relative_paths;
	}

	/** Responsibilities: _project name access_. **/
	public names(): ProjectNames {
		return this._data.source.names;
	}

	/** Responsibilities: _stage timer access_. **/
	public stage_timer(): LintStageTimerContract {
		return this._data.source.stage_timer;
	}

	/** Responsibilities: _analysis identity access_. **/
	public analysis_identity(): ProjectAnalysisIdentityContract {
		return this._data.execution.analysis_identity;
	}

	/** Responsibilities: _context identity access_. **/
	public context_identity(): string {
		return this._data.execution.context_identity;
	}

	/** Responsibilities: _file I/O access_. **/
	public file_io(): IOContract {
		return this._data.execution.file_io;
	}

	/** Responsibilities: _source I/O access_. **/
	public source_io(): ProjectSourceIOContract {
		return this._data.execution.source_io;
	}

	/** Responsibilities: _path adapter access_. **/
	public path_adapter(): NodePathAdapterProtocol {
		return this._data.execution.path_adapter;
	}

	/** Responsibilities: _registry constructor access_. **/
	public registry_constructor(): TypeScriptAstNodeObserverRegistryConstructorContract {
		return this._data.execution.registry_constructor;
	}

	/** Responsibilities: _TypeScript AST adapter access_. **/
	public typescript_ast_adapters(): TypeScriptAstAdapterDependencies {
		return this._data.execution.typescript_ast_adapters;
	}

	/** Responsibilities: _Python import index access_. **/
	public import_index(): PythonImportFileIndexContract {
		return this._data.execution.import_index;
	}
}
