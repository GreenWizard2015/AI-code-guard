import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { RuleContract } from "src/reporting_protocols";
import type { ViolationContract } from "src/reporting_protocols";
import { RuleParameters } from "src/rule_parameters";
import {
	MODULE_FUNCTION_KIND,
	MODULE_PROTOCOL_NAME,
	MODULE_TYPES_SEPARATION_RULE_ID,
	PYTHON_DATA_MODELS_FILE_NAME,
	PYTHON_TYPES_FILE_NAME,
} from "src/rules/constants";
import type { ModuleDeclarationPolicyData } from "src/rules/support/protocols";
import type {
	NormalizedAstFile,
	NormalizedAstModuleDeclarations,
	NormalizedAstSource,
	NormalizedAstSymbolReferences,
} from "src/types";
import type { AstSourceSpan } from "src/types";
import { RuleParameterName } from "src/types";

/** Responsibilities: _module declaration placement_, _forbidden declaration content_, _target path creation_. **/
export class ModuleDeclarationFileAnalysis {
	private readonly _policy: ModuleDeclarationPolicyData;
	private readonly _violations: ViolationContract[];
	private readonly _file: string;
	private readonly _source: NormalizedAstSource;
	private readonly _references: NormalizedAstSymbolReferences;
	private readonly _module_declarations: NormalizedAstModuleDeclarations;
	private readonly _path_adapter: NodePathAdapterProtocol;

	/** Responsibilities: _declaration relocation violation_. **/
	private append_placement(
		spans: readonly AstSourceSpan[],
		declarations: ReadonlySet<string>,
		module_name: string,
		rule: RuleContract,
	): void {
		if (spans.length === 0 || declarations.has(this._path_adapter.basename(this._file))) {
			return;
		}
		const extension = this._file.endsWith(".py") ? "py" : "ts";
		const target = this._path_adapter.join(this._path_adapter.dirname(this._file), `${module_name}.${extension}`);
		const first_span = spans.at(0);
		if (first_span === undefined) {
			return;
		}
		this._violations.push(
			rule.parameterized_violation(
				this._file,
				first_span.start_line + 1,
				new RuleParameters(new Map<RuleParameterName, string>([[RuleParameterName.Target, target]])),
			),
		);
	}

	/** Responsibilities: _forbidden declaration content violation_. **/
	private append_content(line: number, kind: string): void {
		const extension = this._file.endsWith(".py") ? "py" : "ts";
		const parameters = new RuleParameters(
			new Map<RuleParameterName, string>([
				[RuleParameterName.Kind, kind],
				[RuleParameterName.Extension, extension],
			]),
		);
		this._violations.push(this._policy.content_rule.parameterized_violation(this._file, line, parameters));
	}

	/** Responsibilities: _mixed dataclass declaration detection_. **/
	private data_class_mixed(): boolean {
		for (const item of this._source.classes) {
			if (!item.classification.is_data_class) {
				return true;
			}
		}
		for (const item of this._source.functions) {
			if (item.identity.owner.length === 0 && !item.identity.nested) {
				return true;
			}
		}
		for (const item of this._references.named_symbols) {
			if (item.is_module_variable && item.name !== "__all__") {
				return true;
			}
		}
		return this.has_other_declarations();
	}

	/** Responsibilities: _other declaration inventory_. **/
	private has_other_declarations(): boolean {
		const declarations = this._module_declarations;
		if (declarations.module_constant_spans.length > 0) {
			return true;
		}
		if (declarations.module_type_spans.length > 0) {
			return true;
		}
		return declarations.module_protocol_spans.length > 0;
	}

	/** Responsibilities: _data class relocation path_. **/
	private data_class_destination(): string {
		let target_name = PYTHON_TYPES_FILE_NAME;
		if (this._path_adapter.basename(this._file) === PYTHON_TYPES_FILE_NAME) {
			target_name = PYTHON_DATA_MODELS_FILE_NAME;
		}
		return this._path_adapter.join(this._path_adapter.dirname(this._file), target_name);
	}

	/** Responsibilities: _module file analysis initialization_. **/
	public constructor(
		policy: ModuleDeclarationPolicyData,
		violations: ViolationContract[],
		file: string,
		ast: NormalizedAstFile,
		path_adapter: NodePathAdapterProtocol,
	) {
		this._policy = policy;
		this._violations = violations;
		this._file = file;
		this._source = ast.source;
		this._references = ast.references;
		this._module_declarations = ast.module_declarations;
		this._path_adapter = path_adapter;
	}

	/** Responsibilities: _module declaration placement analysis_. **/
	public append_declarations(): void {
		this.append_placement(
			this._module_declarations.module_constant_spans,
			this._policy.constants_files,
			"constants",
			this._policy.constants_rule,
		);
		this.append_placement(
			this._module_declarations.module_type_spans,
			this._policy.type_files,
			"types",
			this._policy.types_rule,
		);
		this.append_placement(
			this._module_declarations.module_protocol_spans,
			this._policy.protocol_files,
			MODULE_PROTOCOL_NAME,
			this._policy.protocols_rule,
		);
	}

	/** Responsibilities: _constants module content analysis_. **/
	public append_forbidden_content(): void {
		for (const first_function of this._source.functions) {
			this.append_content(first_function.identity.start + 1, MODULE_FUNCTION_KIND);
			break;
		}
		for (const first_class of this._source.classes) {
			this.append_content(first_class.identity.start + 1, "class");
			break;
		}
		for (const first_type of this._references.type_declarations) {
			this.append_content(first_type.line + 1, "type");
			break;
		}
	}

	/** Responsibilities: _data class module isolation_. **/
	public append_data_classes(): void {
		const data_class = this._source.classes.find((item) => item.classification.is_data_class);
		if (data_class === undefined) {
			return;
		}
		if (!this.data_class_mixed()) {
			return;
		}
		const already_reported = this._violations.some(
			(item) => item.file() === this._file && item.rule_id() === MODULE_TYPES_SEPARATION_RULE_ID,
		);
		if (already_reported) {
			return;
		}
		const parameters = new RuleParameters(
			new Map<RuleParameterName, string>([[RuleParameterName.Target, this.data_class_destination()]]),
		);
		this._violations.push(
			this._policy.types_rule.parameterized_violation(this._file, data_class.identity.start + 1, parameters),
		);
	}
}
