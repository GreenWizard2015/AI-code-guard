import { ClassStateAssessor } from "src/analysis/metrics/class_state_assessor";
import type { ClassStructureReporterOptions } from "src/analysis/metrics/types";
import { ADAPTER_PROTOCOL_SUFFIX, MAX_CLASS_INTERFACES } from "src/constants";
import { PROCEDURAL_CLASS_JOB_TITLE_SUFFIXES } from "src/constants";
import { DiagnosticRule } from "src/model/diagnostic_rule";
import type { LintFileNameContract } from "src/project_protocols";
import type { ViolationContract } from "src/reporting_protocols";
import { RuleParameters } from "src/rule_parameters";
import type { AstClassNodeIdentity, AstClassNodeStructure } from "src/types";
import type { AstClassNodeClassification } from "src/types";
import { RuleParameterName } from "src/types";

/** Responsibilities: _class design diagnosis_, _class state assessment_. **/
export class ClassDesignReporter {
	private readonly _violations: ViolationContract[];
	private readonly _file_name: LintFileNameContract;
	private readonly _class_identity: AstClassNodeIdentity;
	private readonly _class_structure: AstClassNodeStructure;
	private readonly _classification: AstClassNodeClassification;
	private readonly _project_class_names: ReadonlySet<string>;
	private readonly _project_contract_names: ReadonlySet<string>;
	private readonly _project_alias_names: ReadonlySet<string>;
	private readonly _state_assessor: ClassStateAssessor;

	/** Responsibilities: _procedural class-name diagnosis_. **/
	private append_procedural_name(): void {
		if (!this.matches_job_title()) {
			return;
		}
		const rule = new DiagnosticRule("procedural-class-name");
		this._violations.push(
			rule.parameterized_violation(
				this._file_name.value(),
				this._class_identity.start + 1,
				new RuleParameters(new Map<RuleParameterName, string>([[RuleParameterName.Name, this._class_identity.name]])),
			),
		);
	}

	/** Responsibilities: _procedural class job-title matching_. **/
	private matches_job_title(): boolean {
		const name = this._class_identity.name;
		let singular_name = name;
		if (name.endsWith("ies")) {
			singular_name = `${name.slice(0, -3)}y`;
		} else if (name.endsWith("s")) {
			singular_name = name.slice(0, -1);
		}
		return PROCEDURAL_CLASS_JOB_TITLE_SUFFIXES.some(
			(suffix) => name.endsWith(suffix) || singular_name.endsWith(suffix),
		);
	}

	/** Responsibilities: _external alias inheritance_. **/
	private external_alias_inheritance(): void {
		for (const base_name of this._class_structure.base_class_names) {
			if (!this._project_alias_names.has(base_name)) {
				continue;
			}
			if (this._project_contract_names.has(base_name)) {
				continue;
			}
			const rule = new DiagnosticRule("local-inheritance");
			this._violations.push(
				rule.parameterized_violation(
					this._file_name.value(),
					this._class_identity.start + 1,
					new RuleParameters(new Map<RuleParameterName, string>([[RuleParameterName.BaseName, base_name]])),
				),
			);
			return;
		}
	}

	/** Responsibilities: _unresolved protocol base detection_. **/
	private unresolved_protocol_base(base_name: string): boolean {
		if (!this._classification.protocol) {
			return false;
		}
		if (this._project_class_names.has(base_name)) {
			return false;
		}
		return !this._project_alias_names.has(base_name);
	}

	/** Responsibilities: _concrete base inheritance_. **/
	private invalid_base_inheritance(): boolean {
		for (const base_name of this._class_structure.base_class_names) {
			if (this._project_contract_names.has(base_name) || base_name.length === 0) {
				continue;
			}
			if (this.unresolved_protocol_base(base_name)) {
				continue;
			}
			const rule = new DiagnosticRule("local-inheritance");
			this._violations.push(
				rule.parameterized_violation(
					this._file_name.value(),
					this._class_identity.start + 1,
					new RuleParameters(new Map<RuleParameterName, string>([[RuleParameterName.BaseName, base_name]])),
				),
			);
			return true;
		}
		return false;
	}

	/** Responsibilities: _implemented alias detection_. **/
	private invalid_implementation(): void {
		for (const implemented_name of this._class_structure.interfaces ?? []) {
			if (!this._project_alias_names.has(implemented_name)) {
				continue;
			}
			if (this._project_contract_names.has(implemented_name)) {
				continue;
			}
			const rule = new DiagnosticRule("local-inheritance");
			this._violations.push(
				rule.parameterized_violation(
					this._file_name.value(),
					this._class_identity.start + 1,
					new RuleParameters(new Map<RuleParameterName, string>([[RuleParameterName.BaseName, implemented_name]])),
				),
			);
			return;
		}
	}

	/** Responsibilities: _local inheritance diagnosis_. **/
	private append_local_inheritance(): void {
		if (this._classification.extends_external_class && !this._classification.protocol) {
			this.external_alias_inheritance();
			return;
		}
		if (this.invalid_base_inheritance()) {
			return;
		}
		this.invalid_implementation();
	}

	/** Responsibilities: _project contract implementation_. **/
	private implements_project_contract(): boolean {
		for (const implemented_name of this._class_structure.interfaces) {
			if (this._project_contract_names.has(implemented_name)) {
				return true;
			}
		}
		return false;
	}

	/** Responsibilities: _class initialization_. **/
	public constructor(options: ClassStructureReporterOptions) {
		this._violations = options.violations;
		this._file_name = options.file_name;
		this._class_identity = options.node.identity;
		this._class_structure = options.node.structure;
		this._classification = options.node.classification;
		this._state_assessor = new ClassStateAssessor(
			options.node.structure,
			options.node.field_analysis,
			options.mutated_readonly_fields,
			options.class_state,
		);
		this._project_class_names = options.project_class_names;
		this._project_contract_names = options.project_contract_names;
		this._project_alias_names = options.project_alias_names;
	}

	/** Responsibilities: _class reporting eligibility_. **/
	public reportable_class(): boolean {
		if (this._file_name.test()) {
			return false;
		}
		if (this._classification.type_contract || this._classification.protocol) {
			return false;
		}
		return !this._classification.extends_external_class;
	}

	/** Responsibilities: _class method metric eligibility_. **/
	public reportable_class_methods(): boolean {
		if (this._file_name.test()) {
			return false;
		}
		if (this._classification.type_contract || this._classification.protocol) {
			return false;
		}
		if (!this._classification.extends_external_class) {
			return true;
		}
		const interface_base_names = [...this._class_structure.interfaces, ...this._class_structure.base_class_names];
		return interface_base_names.some((name) => name.endsWith(ADAPTER_PROTOCOL_SUFFIX));
	}

	/** Responsibilities: _interface count diagnosis_. **/
	public report_interface_limit(): void {
		const interfaces = this._class_structure.interfaces ?? [];
		if (interfaces.length <= MAX_CLASS_INTERFACES) {
			return;
		}
		const rule = new DiagnosticRule("class-interface-count");
		this._violations.push(
			rule.parameterized_violation(
				this._file_name.value(),
				this._class_identity.start + 1,
				new RuleParameters(new Map<RuleParameterName, string>([[RuleParameterName.Count, String(interfaces.length)]])),
			),
		);
	}

	/** Responsibilities: _class design diagnostics_. **/
	public report_class_design(): void {
		if (this._file_name.test()) {
			return;
		}
		this.append_local_inheritance();
		if (!this.reportable_class()) {
			return;
		}
		const adapter_protocol = this._class_structure.interfaces.some((name) => name.endsWith(ADAPTER_PROTOCOL_SUFFIX));
		const has_stateful_contract =
			this._state_assessor.stateful() || adapter_protocol || this.implements_project_contract();
		if (!has_stateful_contract) {
			const rule = new DiagnosticRule("stateless-class");
			this._violations.push(rule.violation(this._file_name.value(), this._class_identity.start + 1));
		}
		this.append_procedural_name();
	}
}
