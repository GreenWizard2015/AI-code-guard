import { describe, expect, test } from "@jest/globals";
import { RULE_IDS } from "src/linting/constants";
import { NamingValidation } from "src/rules/typescript/syntax-rules/ast/verifier/declaration-rules/naming/naming_validation";
import { NamingValidationCandidate } from "src/rules/typescript/syntax-rules/ast/verifier/declaration-rules/naming/naming_validation_candidate";
import { RuleParameterName } from "src/types";

describe("naming validation word cache", () => {
	test("reuses immutable word segmentation for a repeated name", () => {
		const validation = new NamingValidation("first.ts");
		const first = validation.name_words("loadSourceRecord");
		const repeated = validation.name_words("loadSourceRecord");
		const expected_words = ["load", "Source", "Record"];

		expect({ words: first, same_result: repeated === first }).toEqual({
			words: expected_words,
			same_result: true,
		});
	});

	test("keeps word segmentation isolated by source name", () => {
		const validation = new NamingValidation("second.ts");
		const names = [validation.name_words("readFile"), validation.name_words("writeFile")];

		expect(names).toEqual([
			["read", "File"],
			["write", "File"],
		]);
	});

	test("normalizes and classifies naming candidates", () => {
		const field_candidate = new NamingValidationCandidate("_cache_key", "type_field", 2);
		const type_candidate = new NamingValidationCandidate("CacheKey", "type", 2);
		const alias_candidate = new NamingValidationCandidate("CacheKey", "type_alias", 2);
		const field = field_candidate.violation_content();
		const type = type_candidate.violation_content();
		const alias = alias_candidate.violation_content();

		expect({
			field_rule: field.rule_id,
			field_kind: field.parameters.value(RuleParameterName.Kind, field.rule_id),
			type_rule: type.rule_id,
			type_label: type.parameters.value(RuleParameterName.Label, type.rule_id),
			alias_rule: alias.rule_id,
			alias_label: alias.parameters.value(RuleParameterName.Label, alias.rule_id),
		}).toEqual({
			field_rule: RULE_IDS.naming,
			field_kind: "field",
			type_rule: RULE_IDS.naming_type,
			type_label: "type",
			alias_rule: RULE_IDS.naming_type,
			alias_label: "type alias",
		});
	});
});
