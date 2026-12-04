import { describe, expect, test } from "@jest/globals";
import { LintRunConfiguration } from "src/core/lint_run_configuration";
import { NodeFileIO } from "src/io/node_file_io";
import { SourceText } from "src/io/source_text";
import { TestFixture } from "tests/core/test-fixture";

describe("Python-specific coding rules", () => {
	test("rejects object construction in class fields", () => {
		const fixture = new TestFixture();
		const violations = fixture.with_lint_request(
			new LintRunConfiguration(new SourceText(), new NodeFileIO(process.cwd())),
			{
				"field-construction.py": ["class CacheOwner:", "    values = Map()", "    helper: object = CacheHelper()"].join(
					"\n",
				),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		expect(violations.filter((item) => item.rule_id() === "field-in-constructor")).toHaveLength(2);
	});

	test("rejects object construction in conditional class fields", () => {
		const fixture = new TestFixture();
		const violations = fixture.with_lint_request(
			new LintRunConfiguration(new SourceText(), new NodeFileIO(process.cwd())),
			{
				"conditional-field.py": [
					"import platform",
					"class Shell:",
					"    def execute(self, command: str) -> str:",
					"        return command.strip()",
					"class Service:",
					"    if platform.system() == 'Windows':",
					"        _shell = Shell()",
					"    def execute(self, command: str) -> str:",
					"        return self._shell.execute(command)",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(violations.filter((item) => item.rule_id() === "field-in-constructor")).toHaveLength(1);
	});

	test("allows immutable Final class marker factories", () => {
		const fixture = new TestFixture();
		const violations = fixture.with_lint_request(
			new LintRunConfiguration(new SourceText(), new NodeFileIO(process.cwd())),
			{
				"marker.py": ["from typing import Final", "class Marker:", "    marker: Final = HookFactory()"].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		expect(violations.filter((item) => item.rule_id() === "field-in-constructor")).toHaveLength(0);
	});

	test("keeps dataclasses free of logic methods", () => {
		const fixture = new TestFixture();
		const violations = fixture.with_lint_request(
			new LintRunConfiguration(new SourceText(), new NodeFileIO(process.cwd())),
			{
				"data-class.py": [
					"from dataclasses import dataclass",
					"",
					"@dataclass",
					"class User:",
					"    name: str",
					"    def __post_init__(self):",
					"        self.name = self.name.strip()",
					"    def normalize(self):",
					"        return self.name.strip()",
				].join("\n"),
				"aliased-data-class.py": [
					"from dataclasses import dataclass as value_record",
					"",
					"@value_record",
					"class UserProfile:",
					"    name: str",
					"    def display_name(self) -> str:",
					"        return self.name.strip()",
					"    def location_label(self) -> str:",
					"        return self.name.upper()",
					"    def contact_label(self) -> str:",
					"        return self.name.lower()",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		expect(violations.filter((item) => item.rule_id() === "python-data-class-method")).toHaveLength(4);
	});

	test("reports repeated type identity checks in production Python logic", () => {
		const fixture = new TestFixture();
		const violations = fixture.with_lint_request(
			new LintRunConfiguration(new SourceText(), new NodeFileIO(process.cwd())),
			{
				"value-reader.py": [
					"from builtins import type as runtime_type",
					"class ValueReader:",
					"    def __init__(self, value: object) -> None:",
					"        self._value = value",
					"    def value_text(self) -> str:",
					"        if type(self._value) is str:",
					"            return self._value",
					"        if type(self._value) is int:",
					"            return str(self._value)",
					"        return 'unsupported'",
					"    def value_kind(self) -> str:",
					"        if runtime_type(self._value) is str:",
					"            return 'text'",
					"        if runtime_type(self._value) is int:",
					"            return 'number'",
					"        return 'other'",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(violations.filter((item) => item.rule_id() === "python-isinstance")).toHaveLength(4);
	});

	test("replaces ABCs with Protocols, including aliases", () => {
		const fixture = new TestFixture();
		const violations = fixture.with_lint_request(
			new LintRunConfiguration(new SourceText(), new NodeFileIO(process.cwd())),
			{
				"abstract.py": [
					"from abc import ABC, abstractmethod",
					"class Contract(ABC):",
					"    @abstractmethod",
					"    def run(self):",
					"        ...",
					"",
					"from abc import ABC as ContractBase, abstractmethod as required",
					"class AliasContract(ContractBase):",
					"    @required",
					"    def close(self):",
					"        ...",
					"",
					"AbstractBase = ABC",
					"Required = abstractmethod",
					"class LocalAliasContract(AbstractBase):",
					"    @Required",
					"    def save(self):",
					"        ...",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		expect(violations.filter((item) => item.rule_id() === "python-abstract-class")).toHaveLength(3);
	});

	test("requires Python test functions to be class methods", () => {
		const fixture = new TestFixture();
		const violations = fixture.with_lint_request(
			new LintRunConfiguration(new SourceText(), new NodeFileIO(process.cwd())),
			{
				"tests/free_test.py": [
					"def test_free_function():",
					"    return True",
					"",
					"class TestMethods:",
					"    def test_method(self):",
					"        return True",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const messages = violations.map((item) => item.message());
		expect(messages).toContain("python tests must be class methods");
		expect(messages.filter((message) => message === "python tests must be class methods")).toHaveLength(1);
	});

	test("requires Python test classes to inherit from unittest.TestCase", () => {
		const fixture = new TestFixture();
		const violations = fixture.with_lint_request(
			new LintRunConfiguration(new SourceText(), new NodeFileIO(process.cwd())),
			{
				"tests/pytest_test.py": [
					"import unittest",
					"import pytest",
					"",
					"class FixtureSupport:",
					"    @pytest.fixture",
					"    def test_resource(self):",
					"        return True",
					"",
					"class TestWithoutBase:",
					"    def test_result(self):",
					"        return True",
					"",
					"class TestUnit(unittest.TestCase):",
					"    def test_result(self):",
					"        return True",
					"",
					"class TestWithBase(pytest.ProjectTestBase):",
					"    def test_result(self):",
					"        return True",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		expect(violations.filter((item) => item.rule_id() === "python-test-class-inheritance")).toHaveLength(2);
	});

	test("limits attribute chains to four levels in Python and TypeScript", () => {
		const fixture = new TestFixture();
		const violations = fixture.with_lint_request(
			new LintRunConfiguration(new SourceText(), new NodeFileIO(process.cwd())),
			{ "chain.py": "value = a.b.c.d.e\n", "chain.ts": "const value = a.b.c.d.e;\n" },
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const depth_violations = violations.filter((item) =>
			item.message().includes("attribute access is too deep (found 5 levels)"),
		);
		const typescript_violations = depth_violations.filter((item) => item.file() === "chain.ts");

		expect({
			message_count: depth_violations.length,
			typescript_message_count: typescript_violations.length,
			hints: typescript_violations.map((item) => item.hint()),
		}).toEqual({
			message_count: 2,
			typescript_message_count: 1,
			hints: expect.arrayContaining([expect.stringContaining("temporary local variables")]),
		});
	});

	test("does not duplicate TypeScript attribute findings after repeated AST normalization", () => {
		const fixture = new TestFixture();
		const violations = fixture.with_lint_request(
			new LintRunConfiguration(new SourceText(), new NodeFileIO(process.cwd())),
			{ "chain.ts": "const value = a.b.c.d.e;\n" },
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		expect(
			violations.filter((item) => item.message() === "attribute access is too deep (found 5 levels)"),
		).toHaveLength(1);
	});

	test("allows four-level attribute chains", () => {
		const fixture = new TestFixture();
		const messages = fixture
			.with_lint_request(
				new LintRunConfiguration(new SourceText(), new NodeFileIO(process.cwd())),
				{ "chain.py": "value = a.b.c.d\n", "chain.ts": "const value = a.b.c.d;\n" },
				(production_lint_configuration, options, mode) =>
					production_lint_configuration.lint_report(options, mode).report.violations,
			)
			.map((item) => item.message());
		expect(messages).not.toContain("attribute access is too deep (found 5 levels)");
	});
});
