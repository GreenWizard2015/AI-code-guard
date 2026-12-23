import type { ClassStateEvidence } from "src/analysis/metrics/types";
import type { AstClassNodeStructure } from "src/types";
import type { AstClassNodeFieldAnalysis } from "src/types";

/** Responsibilities: _class state evidence_, _instance field mutation assessment_. **/
export class ClassStateAssessor {
	private readonly _class_structure: AstClassNodeStructure;
	private readonly _field_analysis: AstClassNodeFieldAnalysis;
	private readonly _mutated_readonly_fields: ReadonlySet<string>;
	private readonly _class_state: ClassStateEvidence;

	/** Responsibilities: _class state initialization_. **/
	public constructor(
		class_structure: AstClassNodeStructure,
		field_analysis: AstClassNodeFieldAnalysis,
		mutated_readonly_fields: ReadonlySet<string>,
		class_state: ClassStateEvidence,
	) {
		this._class_structure = class_structure;
		this._field_analysis = field_analysis;
		this._mutated_readonly_fields = mutated_readonly_fields;
		this._class_state = class_state;
	}

	/** Responsibilities: _instance field state classification_. **/
	public stateful_fields(): boolean {
		for (const field of this._field_analysis.fields) {
			if (field.class_variable || field.class_scope) {
				continue;
			}
			if (!field.readonly || this._mutated_readonly_fields.has(field.name)) {
				return true;
			}
		}
		return false;
	}

	/** Responsibilities: _class state classification_. **/
	public stateful(): boolean {
		if (this.stateful_fields() || this._class_state.inherited_instance_state) {
			return true;
		}
		for (const name of this._class_structure.base_class_names) {
			if (this._class_state.inherited_state_names.has(name)) {
				return true;
			}
		}
		return this._class_state.constructor_injected_state;
	}
}
