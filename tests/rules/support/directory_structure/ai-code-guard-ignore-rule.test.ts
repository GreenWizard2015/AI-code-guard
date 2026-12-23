import { join } from "node:path";
import { InMemoryProjectSourceIO } from "src/io/in_memory_project_source_io";
import { NodePathAdapter } from "src/node_path_adapter";
import { NodePlatformAdapter } from "src/node_platform_adapter";
import type { ViolationContract } from "src/reporting_protocols";
import { AiCodeGuardIgnoreRule } from "src/rules/support/directory_structure/ai_code_guard_ignore_rule";

describe("AI Code Guard ignore rule", () => {
	test("reports when the state directory is not ignored by Git", () => {
		const root = "/virtual/directory-project";
		const path_adapter = new NodePathAdapter();
		const source_io = new InMemoryProjectSourceIO(
			new Map([[join(root, ".gitignore"), "node_modules/\n"]]),
			path_adapter,
		);
		const rule = new AiCodeGuardIgnoreRule(source_io, path_adapter, new NodePlatformAdapter());
		const violations: ViolationContract[] = [];

		rule.append(violations, root);

		expect(violations.map((violation) => violation.rule_id())).toContain("ai-code-guard-directory-ignored");
	});

	test("accepts anchored and unanchored Git ignore entries for the state directory", () => {
		const root = "/virtual/directory-project";
		const results: boolean[] = [];
		for (const pattern of ["/.ai-code-guard/", ".ai-code-guard"]) {
			const path_adapter = new NodePathAdapter();
			const source_io = new InMemoryProjectSourceIO(
				new Map([[join(root, ".gitignore"), `${pattern}\n`]]),
				path_adapter,
			);
			const rule = new AiCodeGuardIgnoreRule(source_io, path_adapter, new NodePlatformAdapter());
			const violations: ViolationContract[] = [];

			rule.append(violations, root);
			results.push(violations.some((violation) => violation.rule_id() === "ai-code-guard-directory-ignored"));
		}

		expect(results).toEqual([false, false]);
	});
});
