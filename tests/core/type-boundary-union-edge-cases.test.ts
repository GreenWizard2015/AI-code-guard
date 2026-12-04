import { describe, expect, test } from "@jest/globals";
import { LintRunConfiguration } from "src/core/lint_run_configuration";
import { NodeFileIO } from "src/io/node_file_io";
import { SourceText } from "src/io/source_text";
import { TestFixture } from "tests/core/test-fixture";

describe("coding-lint type boundary union edge cases", () => {
	test("reports extending interface branches and parenthesized large unions", () => {
		const fixture = new TestFixture();
		const violations = fixture.with_lint_request(
			new LintRunConfiguration(new SourceText(), new NodeFileIO(process.cwd())),
			{
				"extending-union.ts": [
					"interface ItemRecordContract { item_id: string; }",
					"interface ItemRecordWithStatusContract extends ItemRecordContract { status: string; }",
					"type ItemRecord = ItemRecordContract | ItemRecordWithStatusContract;",
				].join("\n"),
				"grouped-large-union.ts": ["type WorkerStatus = ('queued' | 'running') | ('waiting' | 'completed');"].join(
					"\n",
				),
				"grouped-small-union.ts": ["type WorkerStatus = ('queued' | 'running') | 'waiting';"].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const reported_rules = violations.map((item) => `${item.file()}:${item.rule_id()}`);

		expect({
			extending_union: reported_rules.includes("extending-union.ts:typescript-union-contract-bypass"),
			large_grouped_union: reported_rules.includes("grouped-large-union.ts:large-union"),
			small_grouped_union: reported_rules.includes("grouped-small-union.ts:large-union"),
		}).toEqual({ extending_union: true, large_grouped_union: true, small_grouped_union: false });
	});

	test("allows literal aliases, primitive unions, and a single literal", () => {
		const fixture = new TestFixture();
		const violations = fixture.with_lint_request(
			new LintRunConfiguration(new SourceText(), new NodeFileIO(process.cwd())),
			{
				"literal-unions.ts": ["type First = 'first' | 'second';", "type Second = First | 'third';"].join("\n"),
				"primitive-boundary.ts": "function load(value: string | number): string { return String(value); }",
				"single-literal.ts": "type Status = 'ready';",
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		expect({
			literal_aliases: violations
				.filter(
					(item) =>
						item.file() === "literal-unions.ts" &&
						["composite-state-type", "nullable-domain-type", "typescript-union-contract-bypass"].includes(
							item.rule_id(),
						),
				)
				.map((item) => `${item.rule_id()}@${item.file()}:${item.line()}`),
			primitive_union: violations
				.filter(
					(item) =>
						item.file() === "primitive-boundary.ts" &&
						["composite-state-type", "nullable-domain-type"].includes(item.rule_id()),
				)
				.map((item) => `${item.rule_id()}@${item.file()}:${item.line()}`),
			single_literal: violations
				.filter((item) => item.file() === "single-literal.ts" && item.rule_id() === "composite-state-type")
				.map((item) => `${item.rule_id()}@${item.file()}:${item.line()}`),
		}).toEqual({ literal_aliases: [], primitive_union: [], single_literal: [] });
	});

	test("reports nullable and composite intersections at exact type boundaries", () => {
		const fixture = new TestFixture();
		const violations = fixture.with_lint_request(
			new LintRunConfiguration(new SourceText(), new NodeFileIO(process.cwd())),
			{
				"parenthesized-nullable.ts":
					"function load_optional(value: (string | undefined)): string { return String(value); }",
				"intersection-boundary.ts": [
					"function load_composite(",
					"  value: A & B,",
					"): A & B {",
					"  return value;",
					"}",
				].join("\n"),
				"types.ts": [
					"type UserId = { id: string };",
					"type UserName = { name: string };",
					"type Combined = UserId & UserName;",
					"type Explicit = { id: string; name: string };",
				].join("\n"),
				"types.py": [
					"from typing import Protocol",
					"class UserId: pass",
					"class UserName: pass",
					"Combined = UserId & UserName",
					"class ExplicitContract(Protocol):",
					"    id: str",
					"    name: str",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const boundary_violations = violations
			.filter((item) => ["composite-state-type", "nullable-domain-type"].includes(item.rule_id()))
			.map((item) => `${item.rule_id()}@${item.file()}:${item.line()}`)
			.sort();

		expect(boundary_violations).toEqual([
			"composite-state-type@intersection-boundary.ts:2",
			"composite-state-type@intersection-boundary.ts:3",
			"composite-state-type@types.py:4",
			"composite-state-type@types.ts:3",
			"nullable-domain-type@parenthesized-nullable.ts:1",
		]);
	});

	test("follows multi-level interface extensions only when they add members", () => {
		const fixture = new TestFixture();
		const violations = fixture.with_lint_request(
			new LintRunConfiguration(new SourceText(), new NodeFileIO(process.cwd())),
			{
				"transitive-extension.ts": [
					"interface BaseRecordContract { record_id: string; }",
					"interface RecordBridgeContract extends BaseRecordContract {}",
					"interface ExtendedRecordContract extends RecordBridgeContract { status: string; }",
					"type RecordValue = BaseRecordContract | ExtendedRecordContract;",
				].join("\n"),
				"transitive-empty-extension.ts": [
					"interface BaseRecordContract { record_id: string; }",
					"interface RecordBridgeContract extends BaseRecordContract {}",
					"interface SameRecordContract extends RecordBridgeContract {}",
					"type RecordValue = BaseRecordContract | SameRecordContract;",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const bypassed_unions = violations
			.filter((item) => item.rule_id() === "typescript-union-contract-bypass")
			.map((item) => item.file())
			.sort();

		expect(bypassed_unions).toEqual(["transitive-extension.ts"]);
	});
});
