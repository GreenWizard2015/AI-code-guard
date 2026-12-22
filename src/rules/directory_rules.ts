import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { NodeOperatingSystemAdapterProtocol } from "src/node_adapter_protocols";
import type { IOContract } from "src/io/protocols";
import type { DirectoryFileSet } from "src/project_analysis_types";
import type { ViolationContract } from "src/reporting_protocols";
import {
	MODULE_CONSTANT_FILES,
	MODULE_DECLARATION_FILES,
	MODULE_PROTOCOL_FILES,
	MODULE_TYPE_FILES,
} from "src/rules/constants";
import { AiCodeGuardIgnoreRule } from "src/rules/support/directory_structure/ai_code_guard_ignore_rule";
import { DirectoryFacadeRules } from "src/rules/support/directory_structure/directory_facade_rules";
import { DirectorySourceStructure } from "src/rules/support/directory_structure/directory_source_structure";
import { DirectoryStructureRules } from "src/rules/support/directory_structure/directory_structure_rules";
import { ModuleDeclarationsRule } from "src/rules/support/module_declarations_rule";
import type {
	DirectoryRulesContract,
	ModuleDeclarationsRuleContract,
} from "src/shared_services_protocols";
import type { ProjectSourceIOContract } from "src/source_protocols";
import type { AstClassNode, NormalizedAstFile } from "src/types";

/** Responsibilities: _directory structure_, _directory diagnostics_. **/
export class DirectoryRules implements DirectoryRulesContract {
	private readonly _module_declarations_rule: ModuleDeclarationsRuleContract;
	private readonly _ignore_rule: AiCodeGuardIgnoreRule;
	private readonly _file_io: IOContract;
	private readonly _path_adapter: NodePathAdapterProtocol;

	/** Responsibilities: _aggregation configuration file-size diagnostics_. **/
	/** Responsibilities: _directory rule initialization_. **/
	public constructor(
		file_io: IOContract,
		source_io: ProjectSourceIOContract,
		path_adapter: NodePathAdapterProtocol,
		operating_system: NodeOperatingSystemAdapterProtocol,
	) {
		this._file_io = file_io;
		this._path_adapter = path_adapter;
		this._module_declarations_rule = new ModuleDeclarationsRule(
			MODULE_DECLARATION_FILES,
			MODULE_CONSTANT_FILES,
			MODULE_TYPE_FILES,
			MODULE_PROTOCOL_FILES,
			path_adapter,
		);
		this._ignore_rule = new AiCodeGuardIgnoreRule(source_io, path_adapter, operating_system);
	}

	/** Responsibilities: _collection directory-level file-size violations_. **/
	public collect_directory_violations(
		files: string[],
		repo_root: string,
		class_counts: ReadonlyMap<string, readonly AstClassNode[]>,
		source_asts: ReadonlyMap<string, NormalizedAstFile>,
		directory_files: DirectoryFileSet,
	): ViolationContract[] {
		const directory_structure_rules = new DirectoryStructureRules({
			directory_files,
			file_io: this._file_io,
			module_declarations_rule: this._module_declarations_rule,
			facade_rules: new DirectoryFacadeRules(this._path_adapter),
			source_structure: new DirectorySourceStructure(this._path_adapter),
			path_adapter: this._path_adapter,
		});

		const violations: ViolationContract[] = [];
		if (!directory_files.virtual_project) {
			this._ignore_rule.append(violations, repo_root);
		}
		directory_structure_rules.append_directory_violations(violations, files, repo_root, class_counts, source_asts);
		return violations;
	}
}
