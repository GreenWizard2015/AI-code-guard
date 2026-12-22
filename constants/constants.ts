import type { DiagnosticRuleData } from "src/model/types";
import type { AstLanguage } from "src/types";
import { PYTHON_LANGUAGE, RULE_DOCUMENT_DIRECTORY, TYPESCRIPT_CACHE_OWNER } from "src/constants";
import { ARCHITECTURE_RULE_DATA } from "src/rules/catalog/architecture/constants";
import { MODULES_RULE_DATA } from "src/rules/catalog/modules/constants";
import { NAMING_RULE_DATA } from "src/rules/catalog/naming/constants";
import { QUALITY_RULE_DATA } from "src/rules/catalog/quality/constants";
import { TESTING_RULE_DATA } from "src/rules/catalog/testing/constants";
import { TYPES_RULE_DATA } from "src/rules/catalog/types/constants";
import { DIRECTORY_RULE_IDS, UNCLASSIFIED_TASK_REPORT_SCOPE } from "src/rules/constants";

export const RULE_DATA = {
	...TESTING_RULE_DATA,
	...TYPES_RULE_DATA,
	...NAMING_RULE_DATA,
	...ARCHITECTURE_RULE_DATA,
	...MODULES_RULE_DATA,
	...QUALITY_RULE_DATA,
} as const;

export const RULE_DATA_BY_ID = new Map<string, DiagnosticRuleData>(
);
for (const [rule_id, data] of Object.entries(RULE_DATA)) {
	const normalized_data: DiagnosticRuleData = {
		task_report_scope: UNCLASSIFIED_TASK_REPORT_SCOPE,
		...data,
	};
	const entry = {
		rule_id,
		rule_data: {
			...normalized_data,
			task_report_scope: normalized_data.task_report_scope ?? UNCLASSIFIED_TASK_REPORT_SCOPE,
		},
	};
	RULE_DATA_BY_ID.set(entry.rule_id, entry.rule_data);
}

export const RULE_LANGUAGE_BY_ID = new Map<string, AstLanguage>(
	Object.entries({
		"typescript-contract-getter": "typescript",
		"typescript-overload": "typescript",
		"typescript-type-assertion": "typescript",
		"python-test-shape": "python",
		"python-test-class-inheritance": "python",
		"python-test-framework-consistency": "python",
		"python-test-assert": "python",
		"python-test-assert-ending": "python",
		"python-test-assertion-alias": "python",
		"python-explicit-parameter-type": "python",
		"python-all-list-assignment": "python",
		"python-explicit-field-type": "python",
		"python-string-type-annotation": "python",
		"typescript-in-operator": "typescript",
		"python-test-assert-statement": "python",
		"python-test-subtest": "python",
		"typescript-static-method": "typescript",
		"typescript-static-field": "typescript",
		"python-static-method": "python",
		"python-class-method": "python",
		"python-data-class-method": "python",
		"python-abstract-class": "python",
		"python-property-setter": "python",
		"python-property": "python",
		"typescript-getter": "typescript",
		"typescript-setter": "typescript",
		"typescript-prototype-assignment": "typescript",
		"python-type-factory": "python",
		"python-type-cast": "python",
		"python-optional-union": "python",
		"python-conditional-type-alias": "python",
		"typescript-type-guard": "typescript",
		"typescript-union-contract-bypass": "typescript",
		"typescript-rest-union-contract": "typescript",
		"typescript-index-signature": "typescript",
		"python-multi-except": "python",
		"typescript-typeof": "typescript",
		"python-isinstance": "python",
		"typescript-instanceof": "typescript",
		"python-object-setattr": "python",
		"typescript-object-prototype-string": "typescript",
		"typescript-object-assign": "typescript",
		"typescript-object-method-call": "typescript",
		"typescript-logical-assignment": "typescript",
		"typescript-conditional-block": "typescript",
		"python-elif": "python",
		"python-assignment-expression": "python",
		"typescript-console-mock-in-test": "typescript",
		"typescript-console-in-test": "typescript",
		"python-direct-class-init": "python",
		"python-call-method": "python",
		"typescript-explicit-visibility": "typescript",
		"typescript-mutable-field": "typescript",
		"typescript-fake-object": "typescript",
		"typescript-object-literal-return": "typescript",
		"typescript-jest-min-size": "typescript",
		"typescript-jest-max-size": "typescript",
		"typescript-jest-describe-count": "typescript",
		"typescript-jest-nested-describe": "typescript",
		"typescript-jest-test-ending": "typescript",
		"typescript-jest-test-in-describe": "typescript",
		"typescript-jest-test-lambda": "typescript",
		"typescript-jest-test-expect": "typescript",
		"typescript-jest-type-only-test": "typescript",
		"typescript-bare-type-alias": "typescript",
		"typescript-singular-plural-alias": "typescript",
		"typescript-parameter-property": "typescript",
		"typescript-interface-shape": "typescript",
		"typescript-class-callback-fields": "typescript",
		"typescript-bind": "typescript",
		"typescript-dynamic-runtime-usage": "typescript",
		"python-sys-path-mutation": "python",
		"typescript-module-constant-case": "typescript",
		"typescript-module-variable": "typescript",
		"typescript-namespace-file": "typescript",
		"typescript-unknown-parameter-type": "typescript",
		"typescript-dictionary-return": "typescript",
		"typescript-type-operation": "typescript",
		"typescript-inline-object-type": "typescript",
		"typescript-inline-union-type": "typescript",
		"typescript-module-namespace-dependency": "typescript",
		"typescript-literal-object-access": "typescript",
	} as const),
);

export const LANGUAGE_NEUTRAL_RULE_IDS: ReadonlySet<string> = new Set([
	"ai-code-guard-directory-ignored",
	"numeric-file-name",
]);
export const SHARED_RULE_DOCUMENT_IDS: ReadonlySet<string> = new Set(Object.values(DIRECTORY_RULE_IDS));
const DOCUMENT_PATHS_BY_ID = new Map<string, readonly string[]>();
export const RULE_DOCUMENT_PATHS_BY_ID: ReadonlyMap<string, readonly string[]> = DOCUMENT_PATHS_BY_ID;
for (const rule_id of RULE_DATA_BY_ID.keys()) {
	const language = RULE_LANGUAGE_BY_ID.get(rule_id);
	if (language !== undefined) {
		const prefix = `${language}-`;
		let document_id = rule_id;
		if (rule_id.startsWith(prefix)) {
			document_id = rule_id.slice(prefix.length);
		}
		DOCUMENT_PATHS_BY_ID.set(rule_id, [`${RULE_DOCUMENT_DIRECTORY}/${language}/${document_id}.md`]);
	} else if (LANGUAGE_NEUTRAL_RULE_IDS.has(rule_id) || SHARED_RULE_DOCUMENT_IDS.has(rule_id)) {
		DOCUMENT_PATHS_BY_ID.set(rule_id, [`${RULE_DOCUMENT_DIRECTORY}/${rule_id}.md`]);
	} else {
		DOCUMENT_PATHS_BY_ID.set(rule_id, [
			`${RULE_DOCUMENT_DIRECTORY}/${TYPESCRIPT_CACHE_OWNER}/${rule_id}.md`,
			`${RULE_DOCUMENT_DIRECTORY}/${PYTHON_LANGUAGE}/${rule_id}.md`,
		]);
	}
}
