import type { ProjectContextState } from "src/model_types";
import type {
	ProjectSourceContextImportResolutionContract,
	ProjectSourceContextImportsContract,
	ProjectSourceImportsContract,
} from "src/source_protocols";
import type { ProjectSourcePython } from "src/core/project-source/project_source_python";

/** Responsibilities: _context import resolution_, _project import resolution_, _Python import resolution_, _test state access_. **/
export class ProjectSourceImportCacheTestFixture
	implements
		ProjectSourceContextImportsContract,
		ProjectSourceContextImportResolutionContract,
		ProjectSourceImportsContract
{
	private readonly _context_state: ProjectContextState;
	private readonly _python: ProjectSourcePython;

	/** Responsibilities: _test dependency storage_. **/
	public constructor(context_state: ProjectContextState, python: ProjectSourcePython) {
		this._context_state = context_state;
		this._python = python;
	}

	/** Responsibilities: _import cache context state_. **/
	public context_state(): ProjectContextState {
		return this._context_state;
	}

	/** Responsibilities: _Python import session_. **/
	public python(): ProjectSourcePython {
		return this._python;
	}

	/** Responsibilities: _context import specifiers_. **/
	public imports(_file: string): string[] {
		return [];
	}

	/** Responsibilities: _context import lookup_. **/
	public resolve(_file: string, _specifier: string): ProjectSourceContextImportResolutionContract {
		return this;
	}

	/** Responsibilities: _import path lookup_. **/
	public path(): string {
		return "";
	}

	/** Responsibilities: _declaration path lookup_. **/
	public declaration_path(_name: string): string {
		return "";
	}

	/** Responsibilities: _path alias membership_. **/
	public path_alias_configured(specifier = ""): boolean {
		if (specifier.length === 0) {
			return false;
		}
		return specifier.startsWith("src/");
	}

	/** Responsibilities: _specifier path lookup_. **/
	public specifier_path(_file: string, _specifier: string, _files: Set<string>): string {
		return "";
	}

	/** Responsibilities: _project import specifiers_. **/
	public import_specifiers(_file: string, _files: Set<string>): string[] {
		return [];
	}
}
