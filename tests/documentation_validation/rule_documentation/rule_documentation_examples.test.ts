import assert from "node:assert/strict";
import { describe, expect, test } from "@jest/globals";
import { MarkdownLoopExpander } from "documentation_validation/markdown/markdown_loop_expander";
import { RuleDocumentationCatalog } from "documentation_validation/rule_documentation/rule_documentation_catalog";
import { RuleDocumentationExamples } from "documentation_validation/rule_documentation/rule_documentation_examples";
import { DocumentationLanguage, ExampleKind } from "documentation_validation/types";
import { BoundaryFailureClassifier } from "src/io/boundary_failure_classifier";
import { SYSTEM_FAILURE_CODES } from "src/io/constants";
import { NodePathAdapter } from "src/node_path_adapter";
import { DocumentationProjectFixture } from "tests/documentation_validation/documentation_project_fixture";

describe("Markdown documentation example extraction and indexing", () => {
	test("expands numeric ranges as zero-based iterations", () => {
		const markdown = [
			"```ts",
			"{%for index in range(3) %}",
			"const item_{{index}} = true;",
			"{% endfor %}",
			"```",
		].join("\n");
		const expander = new MarkdownLoopExpander(new BoundaryFailureClassifier(SYSTEM_FAILURE_CODES));
		const expanded = expander.expand(markdown);

		const item_lines = expanded.split("\n").filter((line) => line.startsWith("const item_"));
		expect({ count: item_lines.length, first: item_lines[0], second: item_lines[1], third: item_lines[2] }).toEqual({
			count: 3,
			first: "const item_0 = true;",
			second: "const item_1 = true;",
			third: "const item_2 = true;",
		});
	});

	test("reads multi-file source directly from Markdown", () => {
		const fixture = new DocumentationProjectFixture("/virtual/inline-example", {
			"docs/rules/example-inline.md": [
				"## Bad",
				"```ts",
				"// File: src/entry.ts",
				'export class Entry { public read(): string { return "ready"; } }',
				"// File: tests/entry.test.ts",
				'import { Entry } from "src/entry";',
				'test("reads value", () => { expect(new Entry().read()).toBe("ready"); });',
				"```",
				"## Good",
				"```ts",
				"const inline_example = true;",
				"```",
			].join("\n"),
		});
		fixture.initialize_sources(new NodePathAdapter());
		const documentation_catalog = new RuleDocumentationCatalog(
			fixture._root,
			["example-inline"],
			fixture._source_io,
			new NodePathAdapter(),
		);
		const examples = documentation_catalog.describe_rule("example-inline");
		let bad = examples.examples.get(ExampleKind.BAD);
		if (bad === undefined) {
			bad = [];
		}
		const bad_rule = bad[0];
		assert.ok(bad_rule);
		const source_file = bad_rule.source_files[0];
		assert.ok(source_file);
		const test_file = bad_rule.source_files[1];
		assert.ok(test_file);

		expect({
			count: bad.length,
			paths: bad_rule.source_files.map(({ path }) => path),
			source: source_file.text,
			test: test_file.text,
		}).toEqual({
			count: 1,
			paths: ["src/entry.ts", "tests/entry.test.ts"],
			source: 'export class Entry { public read(): string { return "ready"; } }',
			test: 'import { Entry } from "src/entry";\ntest("reads value", () => { expect(new Entry().read()).toBe("ready"); });\n',
		});
	});

	test("preserves fenced example order and independent language indexes", () => {
		const fixture = new DocumentationProjectFixture("/virtual/interleaved-examples", {
			"docs/rules/example-order.md": [
				"# example-order",
				"## Bad",
				"```ts",
				"// File: src/first.ts",
				"const first = true;",
				"```",
				"```python",
				"# File: src/second.py",
				"second = True",
				"```",
				"```typescript",
				"// File: src/third.ts",
				"const third = true;",
				"```",
				"## Good",
				"```py",
				"# File: tests/example.py",
				"example = True",
				"```",
			].join("\n"),
		});
		fixture.initialize_sources(new NodePathAdapter());
		const catalog = new RuleDocumentationCatalog(
			fixture._root,
			["example-order"],
			fixture._source_io,
			new NodePathAdapter(),
		);
		const document = catalog.describe_rule("example-order");
		const bad_examples = document.examples.get(ExampleKind.BAD) ?? [];
		const good_examples = document.examples.get(ExampleKind.GOOD) ?? [];
		const bad_paths = bad_examples.map(({ language, index, source_files }) => {
			const first_source_file = source_files[0];
			assert.ok(first_source_file);
			return { language, index, path: first_source_file.path };
		});
		const good_paths = good_examples.map(({ language, index, source_files }) => {
			const first_source_file = source_files[0];
			assert.ok(first_source_file);
			return { language, index, path: first_source_file.path };
		});

		expect({
			bad_count: bad_paths.length,
			bad: Object.fromEntries(bad_paths.map(({ language, index, path }) => [`${language}:${index}`, path])),
			good_count: good_paths.length,
			good: Object.fromEntries(good_paths.map(({ language, index, path }) => [`${language}:${index}`, path])),
		}).toEqual({
			bad_count: 3,
			bad: {
				[`${DocumentationLanguage.TYPESCRIPT}:0`]: "src/first.ts",
				[`${DocumentationLanguage.PYTHON}:0`]: "src/second.py",
				[`${DocumentationLanguage.TYPESCRIPT}:1`]: "src/third.ts",
			},
			good_count: 1,
			good: { [`${DocumentationLanguage.PYTHON}:0`]: "tests/example.py" },
		});
	});

	test("expands literal loops before extracting source files", () => {
		const fixture = new DocumentationProjectFixture("/virtual/loop-example", {
			"docs/rules/example-loop.md": [
				"## Bad",
				"```ts",
				'{% const examples = [{"name":"First","file":"first"},{"name":"Second","file":"second"}] %}',
				"{%for item in examples %}",
				"// File: src/{{item.file}}.ts",
				"export class Example{{item.name}} {}",
				"{% endfor %}",
				"```",
			].join("\n"),
		});
		fixture.initialize_sources(new NodePathAdapter());
		const documentation_catalog = new RuleDocumentationCatalog(
			fixture._root,
			["example-loop"],
			fixture._source_io,
			new NodePathAdapter(),
		);
		const document = documentation_catalog.describe_rule("example-loop");
		const bad_examples = document.examples.get(ExampleKind.BAD);
		assert.ok(bad_examples);
		const bad_example = bad_examples[0];
		assert.ok(bad_example);
		expect({
			paths: bad_example.source_files.map((file) => file.path),
			sources: bad_example.source_files.map((file) => file.text.trim()),
		}).toEqual({
			paths: ["src/first.ts", "src/second.ts"],
			sources: ["export class ExampleFirst {}", "export class ExampleSecond {}"],
		});
	});

	test("removes empty loops before extracting source files", () => {
		const fixture = new DocumentationProjectFixture("/virtual/empty-loop-example", {
			"docs/rules/example-empty-loop.md": [
				"## Good",
				"```ts",
				"{% const empty_examples = [] %}",
				"{%for unused in empty_examples %}",
				"// File: src/removed.ts",
				"{% endfor %}",
				"const example = true;",
				"```",
			].join("\n"),
		});
		fixture.initialize_sources(new NodePathAdapter());
		const documentation_catalog = new RuleDocumentationCatalog(
			fixture._root,
			["example-empty-loop"],
			fixture._source_io,
			new NodePathAdapter(),
		);
		const document = documentation_catalog.describe_rule("example-empty-loop");
		const good_examples = document.examples.get(ExampleKind.GOOD);
		assert.ok(good_examples);
		const good_example = good_examples[0];
		assert.ok(good_example);
		expect({ paths: good_example.source_files.map((file) => file.path), text: good_example.text.trim() }).toEqual({
			paths: [],
			text: "const example = true;",
		});
	});

	test("indexes and reuses both documented example groups", () => {
		const markdown = "## Bad\n```ts\nconst invalid = true;\n```\n## Good\n```python\nvalid = True\n```";
		const parser = new RuleDocumentationExamples(markdown);
		const bad_examples = parser.bad_examples();
		const good_examples = parser.good_examples();
		expect({
			bad: bad_examples.map(({ kind, language, index }) => ({ kind, language, index })),
			good: good_examples.map(({ kind, language, index }) => ({ kind, language, index })),
			cached: { bad: parser.bad_examples() === bad_examples, good: parser.good_examples() === good_examples },
		}).toEqual({
			bad: [{ kind: ExampleKind.BAD, language: DocumentationLanguage.TYPESCRIPT, index: 0 }],
			good: [{ kind: ExampleKind.GOOD, language: DocumentationLanguage.PYTHON, index: 0 }],
			cached: { bad: true, good: true },
		});
	});
});
