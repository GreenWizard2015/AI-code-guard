import { describe, expect, test } from "@jest/globals";
import { TypeScriptFilePrivateMemberRules } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/type_script_file_private_member_rules";
import { PrivateAccessAnalysis } from "src/rules/typescript/syntax-rules/ast/verifier/inherited-state/private_access_analysis";
import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import { TypeScriptAstFileFixture } from "tests/model/type_script_ast_file_fixture";
import { PrivateAccessAnalysisTestFixture } from "tests/rules/typescript/syntax-rules/ast/verifier/inherited-state/private_access_analysis_test_fixture";

describe("private member access", () => {
	test("reports external access and allows access owned by the declaring class", () => {
		const fixture = new PrivateAccessAnalysisTestFixture(
			[
				"class Vault {",
				"  private token: string;",
				"  label: string;",
				"  read(): string { return this.token; }",
				"}",
				"const vault = new Vault();",
				"vault.token;",
				"vault.label;",
			].join("\n"),
			new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly()),
		);
		const rule = new PrivateAccessAnalysis(fixture.options(), fixture.member_keys(), fixture.registry_factory());
		const violations = fixture.analyze(rule);
		const stage_names = fixture
			.stage_timer()
			.durations()
			.map((stage) => stage.name);

		expect({
			violations: violations.map((violation) => [violation.rule_id(), violation.line()]),
			has_property_measurement: stage_names.includes(
				"file-analysis.typescript.script-rule.private-member-access.reference-resolution.properties",
			),
			has_import_measurement: stage_names.includes(
				"file-analysis.typescript.script-rule.private-member-access.reference-resolution.imports",
			),
		}).toEqual({
			violations: [["private-member", 7]],
			has_property_measurement: true,
			has_import_measurement: true,
		});
	});

	test("skips reference resolution for a private member used only by its declaring class", () => {
		const fixture = new PrivateAccessAnalysisTestFixture(
			["class Vault {", "  private token: string;", "  read(): string { return this.token; }", "}"].join("\n"),
			new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly()),
		);
		const rule = new PrivateAccessAnalysis(fixture.options(), fixture.member_keys(), fixture.registry_factory());
		const violations = fixture.analyze(rule);

		expect(violations).toHaveLength(0);
		expect(fixture.stage_timer().durations()).toHaveLength(0);
	});

	test("still resolves same-named private members declared by different classes", () => {
		const fixture = new PrivateAccessAnalysisTestFixture(
			[
				"class Vault { private token: string; }",
				"class Reader {",
				"  private token: string;",
				"  read(vault: Vault): string { return vault.token; }",
				"}",
			].join("\n"),
			new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly()),
		);
		const rule = new PrivateAccessAnalysis(fixture.options(), fixture.member_keys(), fixture.registry_factory());
		const violations = fixture.analyze(rule);

		expect(violations.map((violation) => [violation.rule_id(), violation.line()])).toEqual([["private-member", 4]]);
	});

	test("ignores access to a public member", () => {
		const fixture = new PrivateAccessAnalysisTestFixture(
			["class Vault { token: string; }", "const vault = new Vault();", "vault.token;"].join("\n"),
			new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly()),
		);
		const rule = new PrivateAccessAnalysis(fixture.options(), fixture.member_keys(), fixture.registry_factory());
		const violations = fixture.analyze(rule);

		expect(violations).toHaveLength(0);
	});

	test("ignores public accesses when the file declares unrelated private members", () => {
		const fixture = new PrivateAccessAnalysisTestFixture(
			["class Vault { private token: string; label: string; }", "const vault = new Vault();", "vault.label;"].join(
				"\n",
			),
			new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly()),
		);
		const rule = new PrivateAccessAnalysis(fixture.options(), fixture.member_keys(), fixture.registry_factory());
		const violations = fixture.analyze(rule);

		expect(violations).toHaveLength(0);
	});

	test("resolves accesses after collecting private members declared later in the file", () => {
		const fixture = new PrivateAccessAnalysisTestFixture(
			["const vault = new Vault();", "vault.token;", "class Vault { private token: string; }"].join("\n"),
			new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly()),
		);
		const rule = new PrivateAccessAnalysis(fixture.options(), fixture.member_keys(), fixture.registry_factory());
		const violations = fixture.analyze(rule);

		expect(violations.map((violation) => [violation.rule_id(), violation.line()])).toEqual([["private-member", 2]]);
	});

	test("activates only for files that can declare class private members", () => {
		const fixture = new PrivateAccessAnalysisTestFixture(
			"",
			new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly()),
		);
		const rule = new TypeScriptFilePrivateMemberRules(
			fixture.registry_factory(),
			fixture.ast_adapters(),
			fixture.path_adapter(),
		);
		const sources = [
			{ source: "class Vault { private token: string; }", active: true },
			{ source: "const Vault = class { #token = 1; };", active: true },
			{ source: "const token = target[key];", active: false },
			{ source: "interface Vault { token: string; }", active: false },
		];

		expect(sources.map(({ source }) => rule.active_for(source))).toEqual(sources.map(({ active }) => active));
	});
});
