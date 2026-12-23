import { describe, expect, test } from "@jest/globals";
import { FakeObjectReturnAnalysis } from "src/linting/test-support/fake_object_return_analysis";
import { FakeObjectReturnAnalysisTestFixture } from "tests/linting/test-support/fake_object_return_analysis_test_fixture";
import { FakeObjectTestFixture } from "tests/linting/test-support/fake_object_test_fixture";

describe("fake object return analysis", () => {
	test("allows callable object literals returned directly from a method", () => {
		const fixture = new FakeObjectReturnAnalysisTestFixture(new FakeObjectTestFixture());
		const object_literal = fixture.object_literal(
			"class ConfigHost { host() { return { fileExists: () => true, readFile: () => undefined }; } }",
		);
		const adapters = fixture.ast_adapters();
		const analysis = new FakeObjectReturnAnalysis(
			adapters.declarations,
			adapters.expressions.shape,
			adapters.expressions.wrappers,
			adapters.compiler.traversal,
			adapters.statements.control,
		);

		expect(analysis.local_object_return(object_literal)).toBe(true);
	});

	test("does not classify module-level objects as local returns", () => {
		const fixture = new FakeObjectReturnAnalysisTestFixture(new FakeObjectTestFixture());
		const object_literal = fixture.object_literal(
			"const config_host = { fileExists: () => true, readFile: () => undefined };",
		);
		const adapters = fixture.ast_adapters();
		const analysis = new FakeObjectReturnAnalysis(
			adapters.declarations,
			adapters.expressions.shape,
			adapters.expressions.wrappers,
			adapters.compiler.traversal,
			adapters.statements.control,
		);

		expect(analysis.local_object_return(object_literal)).toBe(false);
	});
});
