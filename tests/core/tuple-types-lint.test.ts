import { describe, expect, test } from "@jest/globals";
import { LintRunConfiguration } from "src/core/lint_run_configuration";
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import { TestFixture } from "tests/core/test-fixture";

describe("tuple type rules", () => {
	test("reports positional tuple contracts across languages and aliases", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			fixture.lint_configuration(),
			{
				"readonly.ts": "export type Result = readonly [file: string, name: string];",
				"positional.ts": "export type Result = [string, number];",
				"python-tuple.py": 'def resolve() -> tuple[str, int]:\n    return "file", 1\n',
				"python-native-alias.py": [
					"import http.client",
					"PreparedFileHttpRequest = tuple[http.client.HTTPConnection, str, bytes, dict[str, str]]",
					"def prepare() -> PreparedFileHttpRequest:",
					"    return None",
				].join("\n"),
				"python-union-alias.py": [
					"from __future__ import annotations",
					"",
					"CoordinateInput = tuple[int, int] | None",
					"",
					"def normalize(value: CoordinateInput) -> CoordinateInput:",
					"    return value",
				].join("\n"),
				"tests/proxy/files/runtime/files_test_runtime.py": [
					"import http.client",
					"PreparedFileHttpRequest = tuple[http.client.HTTPConnection, str, bytes, dict[str, str]]",
					"def prepare() -> PreparedFileHttpRequest:",
					"    return None",
				].join("\n"),
				"python-native-forms.py": [
					"NativeTuple = tuple",
					"def resolve_bare(value: tuple) -> NativeTuple:",
					"    return value",
					"def resolve_nested(value: list[tuple[str, int]]) -> None:",
					"    return None",
					"def resolve_union(value: tuple | None) -> None:",
					"    return None",
					"import builtins as native_types",
					"def resolve_qualified(value: native_types.tuple) -> None:",
					"    return None",
					"from builtins import tuple as BuiltinTuple",
					"def resolve_import_alias(value: BuiltinTuple) -> None:",
					"    return None",
					"import typing",
					"from typing import Tuple",
					"def resolve_typing_alias(value: Tuple) -> None:",
					"    return None",
					"def resolve_qualified_typing(value: typing.Tuple) -> None:",
					"    return None",
				].join("\n"),
				"python-alias.py": [
					"from typing import Tuple",
					"TupleAlias = Tuple",
					"def resolve(value: TupleAlias[str, int]) -> TupleAlias[str, int]:",
					"    return value",
					"TupleDestructured, ignored = (Tuple, None)",
					"def resolve_destructured(value: TupleDestructured[str, int]) -> TupleDestructured[str, int]:",
					"    return value",
					"TupleStar, *ignored = (Tuple, None, None)",
					"def resolve_star(value: TupleStar[str, int]) -> TupleStar[str, int]:",
					"    return value",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				LintRunConfiguration.prototype.lint_report.call(production_lint_configuration, options, mode).report.violations,
		);
		const tuple_locations = violations
			.filter((item) => item.rule_id() === "tuple-type")
			.map((item) => `${item.file()}:${item.line()}`)
			.sort();
		const tuple_location_counts = new Map<string, number>();
		for (const location of tuple_locations) {
			tuple_location_counts.set(location, (tuple_location_counts.get(location) ?? 0) + 1);
		}
		expect(Object.fromEntries(tuple_location_counts)).toEqual({
			"positional.ts:1": 1,
			"python-alias.py:3": 2,
			"python-alias.py:6": 2,
			"python-alias.py:9": 2,
			"python-native-forms.py:2": 2,
			"python-native-forms.py:4": 1,
			"python-native-forms.py:6": 1,
			"python-native-forms.py:9": 1,
			"python-native-forms.py:12": 1,
			"python-native-forms.py:16": 1,
			"python-native-forms.py:18": 1,
			"python-native-alias.py:3": 1,
			"python-union-alias.py:5": 2,
			"tests/proxy/files/runtime/files_test_runtime.py:3": 1,
			"python-tuple.py:1": 1,
			"readonly.ts:1": 1,
		});
	});

	test("accepts named result contracts", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			fixture.lint_configuration(),
			{ "named-result.ts": "export interface NamedResult { file: string; name: string; }" },
			(production_lint_configuration, options, mode) =>
				LintRunConfiguration.prototype.lint_report.call(production_lint_configuration, options, mode).report.violations,
		);
		const named_result_locations = violations
			.filter((item) => item.file() === "named-result.ts" && item.rule_id() === "tuple-type")
			.map((item) => `${item.file()}:${item.line()}`);

		expect(named_result_locations).toEqual([]);
	});
});
