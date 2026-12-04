import type { NamingSourceLocation, NamingValidationContract } from "src/analysis_protocols";
import { MODULE_CONSTANT_KIND, MODULE_TYPE_KIND, TYPE_ALIAS_KIND, TYPE_FIELD_SYMBOL_KIND } from "src/constants";
import type { NamedSymbol } from "src/model/ast/normalized_ast_types";
import type { NamedLine } from "src/model/ast/normalized_ast_types";
import { DiagnosticRule } from "src/model/diagnostic_rule";
import type { ViolationContract } from "src/reporting_protocols";
import { MAX_NAME_WORDS, PASCAL_CASE_PATTERN, SNAKE_CASE_PATTERN, UPPER_CASE_PATTERN } from "src/rules/constants";
import { NamingValidationCandidate } from "src/rules/typescript/syntax-rules/ast/verifier/declaration-rules/naming/naming_validation_candidate";
import type { NamingValidationCandidateContract } from "src/rules/typescript/syntax-rules/ast/verifier/declaration-rules/naming/naming_validation_types";
import { RuleParameterName, RuleParameters } from "src/types";

/** Responsibilities: _symbol naming validation_, _name-specific diagnostic reporting_. **/
export class NamingValidation implements NamingValidationContract {
	private readonly _file: string;
	private readonly _word_cache: Map<string, readonly string[]>;
	private readonly _max_name_words: number;
	private readonly _snake_case_pattern: RegExp;
	private readonly _upper_case_pattern: RegExp;
	private readonly _pascal_case_pattern: RegExp;

	/** Responsibilities: _validation symbol name against_. **/
	private valid_symbol_name(
		symbol_name: string,
		symbol_kind: string,
		is_module_constant: boolean,
		words: readonly string[],
	): boolean {
		const is_snake_case = this._snake_case_pattern.test(symbol_name);
		if (!this.valid_case_name(symbol_name)) {
			return false;
		}
		const is_constant = symbol_kind === MODULE_CONSTANT_KIND;
		if (is_snake_case && is_constant && is_module_constant) {
			return false;
		}
		return words.length <= this._max_name_words;
	}

	/** Responsibilities: _classification name follows configuration_. **/
	private valid_case_name(case_candidate: string): boolean {
		const is_snake_case = this._snake_case_pattern.test(case_candidate);
		const is_upper_case = this._upper_case_pattern.test(case_candidate);
		const starts_dunder = case_candidate.startsWith("__");
		if (!starts_dunder) {
			return is_snake_case || is_upper_case;
		}
		const is_dunder = case_candidate.endsWith("__");
		if (is_snake_case) {
			return true;
		}
		if (is_upper_case) {
			return true;
		}
		return is_dunder;
	}

	/** Responsibilities: _classification leading underscore allowance_. **/
	private leading_underscore_allowed(
		underscore_candidate: string,
		underscore_kind: string,
		visibility: string,
	): boolean {
		if (!underscore_candidate.startsWith("_")) {
			return true;
		}
		if (/^_+$/u.test(underscore_candidate) || underscore_kind === "field") {
			return true;
		}
		if (underscore_kind === TYPE_FIELD_SYMBOL_KIND) {
			return false;
		}
		return underscore_kind === "method" && (/^__.*__$/u.test(underscore_candidate) || visibility === "private");
	}

	/** Responsibilities: _reporting symbol name satisfies_. **/
	private valid_name(
		candidate_name: string,
		candidate_kind: string,
		is_module_constant: boolean,
		words: readonly string[],
		visibility = "public",
	): boolean {
		if (!this.leading_underscore_allowed(candidate_name, candidate_kind, visibility)) {
			return false;
		}
		if (/^_+$/u.test(candidate_name)) {
			return true;
		}
		const is_type = candidate_kind === TYPE_ALIAS_KIND || candidate_kind === MODULE_TYPE_KIND;
		if (is_type) {
			return this._pascal_case_pattern.test(candidate_name);
		}
		return this.valid_symbol_name(candidate_name, candidate_kind, is_module_constant, words);
	}

	/** Responsibilities: _private field naming violation_. **/
	private private_field_violation(name: string, location: NamingSourceLocation): ViolationContract {
		const rule = new DiagnosticRule("naming-private");
		const parameters = new RuleParameters(
			new Map<RuleParameterName, string>([
				[RuleParameterName.Label, "field"],
				[RuleParameterName.Name, name],
			]),
		);
		return rule.parameterized_violation(this._file, location.line + 1, parameters);
	}

	/** Responsibilities: _invalid symbol naming violation_. **/
	private invalid_symbol_violation(
		candidate: NamingValidationCandidateContract,
		location: NamingSourceLocation,
	): ViolationContract {
		const content = candidate.violation_content();
		const rule = new DiagnosticRule(content.rule_id);
		return rule.parameterized_violation(this._file, location.line + 1, content.parameters);
	}

	/** Responsibilities: _naming analysis cache initialization_. **/
	public constructor(file: string) {
		this._file = file;
		this._word_cache = new Map<string, readonly string[]>();
		this._max_name_words = MAX_NAME_WORDS;
		this._snake_case_pattern = SNAKE_CASE_PATTERN;
		this._upper_case_pattern = UPPER_CASE_PATTERN;
		this._pascal_case_pattern = PASCAL_CASE_PATTERN;
	}

	/** Responsibilities: _symbol name normalization segmentation_. **/
	public name_words(word_source: string): readonly string[] {
		const cached_words = this._word_cache.get(word_source);
		if (cached_words !== undefined) {
			return cached_words;
		}
		const without_hashes = word_source.replace(/^#+/u, "");
		const with_separators = without_hashes.replace(/([a-z0-9])([A-Z])/gu, "$1_$2");
		const normalized = with_separators.replace(/^_+|_+$/gu, "");
		const words = normalized.split("_").filter((word) => word.length > 0);
		this._word_cache.set(word_source, words);
		return words;
	}

	/** Responsibilities: _standard symbol naming violations_. **/
	public append_standard_violation(violations: ViolationContract[], symbol: NamedSymbol): void {
		const location: NamingSourceLocation = { line: symbol.line };
		if (symbol.kind === TYPE_FIELD_SYMBOL_KIND && symbol.name.startsWith("_")) {
			violations.push(this.private_field_violation(symbol.name, location));
			return;
		}
		const words = this.name_words(symbol.name);
		if (this.valid_name(symbol.name, symbol.kind, symbol.is_module_constant, words, symbol.visibility)) {
			return;
		}
		const candidate = new NamingValidationCandidate(symbol.name, symbol.kind, words.length);
		violations.push(this.invalid_symbol_violation(candidate, location));
	}

	/** Responsibilities: _type declaration name diagnostics_. **/
	public append_type_violation(violations: ViolationContract[], declaration: NamedLine): void {
		const words = this.name_words(declaration.name);
		if (this.valid_name(declaration.name, "type", false, words)) {
			return;
		}
		const candidate = new NamingValidationCandidate(declaration.name, "type", words.length);
		const content = candidate.violation_content();
		const rule = new DiagnosticRule(content.rule_id);
		violations.push(rule.parameterized_violation(this._file, declaration.line + 1, content.parameters));
	}
}
