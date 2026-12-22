import { MODULE_TYPE_KIND, TYPE_ALIAS_KIND, TYPE_FIELD_SYMBOL_KIND } from "src/constants";
import { RULE_IDS } from "src/linting/constants";
import type { ViolationContent } from "src/model_types";
import type { NamingValidationCandidateContract } from "src/rules/typescript/syntax-rules/ast/verifier/declaration-rules/naming/types";
import { RuleParameterName } from "src/types";
import { RuleParameters } from "src/rule_parameters";

/** Responsibilities: _naming kind semantics_, _violation metadata_. **/
export class NamingValidationCandidate implements NamingValidationCandidateContract {
	private readonly _name: string;
	private readonly _kind: string;
	private readonly _word_count: number;

	/** Responsibilities: _naming kind normalization_. **/
	private normalized_kind(): string {
		if (this._kind === TYPE_FIELD_SYMBOL_KIND) {
			return "field";
		}
		return this._kind;
	}

	/** Responsibilities: _naming type label_. **/
	private type_label(): string {
		if (this.normalized_kind() === "type") {
			return "type";
		}
		return "type alias";
	}

	/** Responsibilities: _candidate identity initialization_. **/
	public constructor(name: string, kind: string, word_count: number) {
		this._name = name;
		this._kind = kind;
		this._word_count = word_count;
	}

	/** Responsibilities: _naming violation content_. **/
	public violation_content(): ViolationContent {
		const kind = this.normalized_kind();
		if (kind === MODULE_TYPE_KIND || kind === TYPE_ALIAS_KIND) {
			return {
				rule_id: RULE_IDS.naming_type,
				parameters: new RuleParameters(
					new Map<RuleParameterName, string>([
						[RuleParameterName.Label, this.type_label()],
						[RuleParameterName.Name, this._name],
					]),
				),
			};
		}
		return {
			rule_id: RULE_IDS.naming,
			parameters: new RuleParameters(
				new Map<RuleParameterName, string>([
					[RuleParameterName.Kind, kind],
					[RuleParameterName.Name, this._name],
					[RuleParameterName.WordCount, String(this._word_count)],
				]),
			),
		};
	}
}
