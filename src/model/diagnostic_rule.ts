import { RULE_DATA_BY_ID, RULE_LANGUAGE_BY_ID } from "constants/constants";
import { PYTHON_LANGUAGE, TYPESCRIPT_CACHE_OWNER } from "src/constants";
import type { DiagnosticRuleContract } from "src/model/protocols";
import type { DiagnosticRuleData } from "src/model/types";
import { ViolationValue } from "src/model/violation_value";
import type { ViolationContract } from "src/reporting_protocols";
import { RuleParameters } from "src/rule_parameters";
import type { RuleParametersContract } from "src/type_script_reference_protocols";
import type { RuleParameterName } from "src/types";

/** Responsibilities: _rule metadata resolution_, _diagnostic violations rendering_. **/
export class DiagnosticRule implements DiagnosticRuleContract {
	private readonly _rule_id: string;
	private readonly _rule_data: DiagnosticRuleData;
	private readonly _languages: ReadonlySet<string>;

	/** Responsibilities: _source language classification_. **/
	private source_language(file_path: string): string {
		if (file_path.toLowerCase().endsWith(".py")) {
			return PYTHON_LANGUAGE;
		}
		return TYPESCRIPT_CACHE_OWNER;
	}

	/** Responsibilities: _rule language description_. **/
	private language_label(): string {
		if (this._languages.size > 1) {
			return "shared";
		}
		for (const language of this._languages) {
			return language;
		}
		throw new Error(`Rule "${this._rule_id}" has no registered language.`);
	}

	/** Responsibilities: _initialization rule metadata rule_. **/
	public constructor(rule_id: string) {
		const rule_data = RULE_DATA_BY_ID.get(rule_id);
		if (rule_data === undefined) {
			throw new Error(`Unknown coding rule "${rule_id}".`);
		}
		const registered_language = RULE_LANGUAGE_BY_ID.get(rule_id);
		const languages = new Set<string>();
		if (registered_language === undefined) {
			languages.add(TYPESCRIPT_CACHE_OWNER);
			languages.add(PYTHON_LANGUAGE);
		} else {
			languages.add(registered_language);
		}
		this._rule_id = rule_id;
		this._rule_data = rule_data;
		this._languages = languages;
	}

	/** Responsibilities: _rule source-language support_. **/
	public supports_file(candidate_path: string): boolean {
		return this._languages.has(this.source_language(candidate_path));
	}

	/** Responsibilities: _parameter-free violation creation_. **/
	public violation(target_file: string, line: number): ViolationContract {
		const language = this.language_label();
		if (!this.supports_file(target_file)) {
			const file_language = this.source_language(target_file);
			throw new Error(`Rule "${this._rule_id}" is registered for ${language}, not ${file_language}.`);
		}
		const parameters = new RuleParameters(new Map<RuleParameterName, string>());
		return new ViolationValue({
			file: target_file,
			line,
			message: parameters.render(this._rule_data.message, this._rule_id),
			hint: parameters.render(this._rule_data.hint, this._rule_id),
			rule_id: this._rule_id,
			scope_category: this._rule_data.scope_category,
		});
	}

	/** Responsibilities: _parameterized violation creation_. **/
	public parameterized_violation(
		target_file: string,
		line: number,
		violation_parameters: RuleParametersContract,
	): ViolationContract {
		const language = this.language_label();
		if (!this.supports_file(target_file)) {
			const file_language = this.source_language(target_file);
			throw new Error(`Rule "${this._rule_id}" is registered for ${language}, not ${file_language}.`);
		}
		return new ViolationValue({
			file: target_file,
			line,
			message: violation_parameters.render(this._rule_data.message, this._rule_id),
			hint: violation_parameters.render(this._rule_data.hint, this._rule_id),
			rule_id: this._rule_id,
			scope_category: this._rule_data.scope_category,
		});
	}
}
